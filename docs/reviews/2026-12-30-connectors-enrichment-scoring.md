# Routine review — connectors / enrichment / platform-feeds / scoring (2026-12-30)

Focus area (Wednesday): `lib/connectors`, `lib/enrichment`, `lib/platform-feeds`,
`lib/scoring*`.

**No code was changed — this is a findings-only review.** On the `dev` base
`npm run typecheck` is clean but `npm test` is **red** (5 failing tests, 3 of
them in this focus area), and the focus-area failures can only be resolved by a
product decision on a recorded decision (`decisions.md §40`). Per the routine's
verification gate ("if either fails and you cannot fix it … open a findings-only
PR"), nothing was committed; each finding below includes the fix a maintainer
would apply.

Verification on the `dev` base:

- `npm run typecheck` — clean.
- `npm test` — **5 failed | 3006 passed | 4 skipped**. Failing:
  - `tests/enrichment-source-timeout.test.ts` ×2 — focus area (Finding 1a).
  - `tests/alienvault-otx-retry.test.ts` ×1 — focus area (Finding 1b).
  - `tests/feed-discover.test.ts` ×1 — out of scope (`lib/server`); the direct
    `probeFeedOrDiscover(...)` test performs a real SSRF-safe fetch and fails
    only because this sandbox has no outbound network — an environment artifact,
    not a code defect.
  - `tests/indicator-response-guidance.test.ts` ×1 — out of scope (`lib/lookup`);
    a stale assertion: copy now reads "40 **distinct** reporters across 3
    countries …" but the test regex still expects "40 reporters across 3
    countries". Flagged for that module's owner.

---

## 1 — HIGH (process): focus-area test suite is red on `dev`; decisions.md §40 is stale

**Root cause:** commit `d006c72` ("feat(lookup): pull OTX associated files as
unscored association context") shipped two behavior changes without updating the
tests that pin them or the decision that documents them.

### 1a — OTX enrichment timeout is 28s in code, 20s in the test and §40

`lib/enrichment/source-timeout.ts:11`

```ts
const DEFAULT_OTX_SOURCE_TIMEOUT_MS = 28_000;
```

`tests/enrichment-source-timeout.test.ts:23,30` assert OTX resolves to
`20_000`, and `decisions.md §40` states: *"OTX gets a 20s outer budget
(`ENRICHMENT_SOURCE_TIMEOUT_MS_ALIENVAULT_OTX`), one in-adapter retry (~9s per
attempt + 300ms gap)."* The code comment now justifies 28s as covering
`/general` + `/malware` + optional MalwareBazaar labels.

Result: two deterministic (non-network) test failures on every checkout.

### 1b — OTX adapter now issues 3 fetches, the retry test still expects 2

`tests/alienvault-otx-retry.test.ts:59` asserts `fetchMock` is called **2**
times (first attempt aborts → one retry). The adapter now makes a **3rd** fetch
— the `/malware` associated-files pull added in `d006c72` — so the test fails
with "called 2 times, but got 3 times".

**Why not fixed (and the open question).** The code behavior (28s budget; the
`/malware` pull) is deliberate per the feature, so the tests are simply stale.
But resolving it correctly requires choosing a side of a doc/code conflict:
either **28s is the new intended budget** (then update §40 and both
`enrichment-source-timeout.test.ts` expectations, and update the retry test to
expect the `/malware` call), or **OTX should remain at 20s** per §40 (then the
code is a regression to revert). Per the routine's rule — *"if you think a
recorded decision is now wrong, raise it as a question; do not change behavior"*
— this is raised rather than fixed.

> **Question for maintainers:** Is 28s the intended OTX budget now that the
> adapter fans out `/general` + `/malware` + MalwareBazaar labels? If so, §40
> and the two focus-area tests need updating; if not, `source-timeout.ts` should
> go back to 20s.

---

## 2 — MEDIUM (correctness): AbuseIPDB per-report evidence id uses a positional array index → duplicate evidence on every re-enrichment

`lib/connectors/abuseipdb.ts:324`

```ts
externalId: `abuseipdb:${data.ipAddress}:report:${reportDate}:${index}`,
```

`index` is the position within the top-N most-recent reports
(`buildAbuseIPDBContext` slices `data.reports.slice(0, MAX_REPORT_CLAIMS)`).
AbuseIPDB `/check` reports carry **no stable id** (`abuseipdb-types.ts` exposes
only `reportedAt`, `comment`, `categories`, `reporterCountryCode`), and
`reportDate` is day-granularity, so the position is the only thing making each
report's id unique — and the position is not stable across pulls.

Evidence identity downstream is `externalEvidenceId(externalId)`, and
`applyEnrichmentToIndicator` (`lib/enrichment/apply.ts`) treats an id it hasn't
seen as a brand-new row.

**Concrete failure.** Pull 1 sees reports `[A(06-02), B(06-01), C(06-01)]` →
ids `…report:2026-06-02:0`, `…2026-06-01:1`, `…2026-06-01:2`. On the next
enrichment a newer report `D(06-03)` has arrived → the array is
`[D, A, B, C]` → A becomes `…2026-06-02:1`, B/C become `…2026-06-01:2`/`:3`.
A, B and C now have **new** externalIds → three **duplicate**
`human_analyst_assertion` evidence rows for the same physical reports. Every
later refresh that observes a new report re-duplicates all shifted older rows →
unbounded duplicate-evidence growth per watched IP.

**Blast radius.** The verdict score is largely protected:
`collapseActiveEvidenceForScoring` (`lib/scoring.ts:419`) keeps one row per
`(sourceId, claimType)`, so the scorer sees a single collapsed AbuseIPDB
assertion. But uncollapsed consumers *do* see the duplicates — in particular the
AbuseIPDB report-row disposition fallback that reads every active
`human_analyst_assertion` directly (see the `selectActiveEvidence` doc comment,
`lib/scoring.ts:443-453`), plus any evidence listing / count surface and the
evidence table's growth.

**Fix (not applied — findings-only run).** Derive the id suffix from a
content hash of the stable report fields instead of the array position, e.g.
`…:report:${sha1(reportedAt + '|' + comment + '|' + categories.join(',') + '|' + (reporterCountryCode ?? ''))}`.
The same physical report then keeps one id across pulls. Note the change alters
evidence idempotency keying: existing positional rows won't match the new
content-hash ids, so a one-time duplication occurs at the transition, after
which ids are stable. The `:reputation:` and `:network:` claims on this adapter
are already keyed on ip + day only and are unaffected.

---

## 3 — LOW–MEDIUM (needs a semantics decision): Recorded Future emits an affirmative-benign signal from a low risk score

`lib/connectors/recorded-future.ts:247`

```ts
signal: score >= 65 ? "supporting" : score >= 25 ? "neutral" : "contradicting",
```

A risk score `< 25` produces a `reputation_assertion` with
`signal: "contradicting"` — an affirmative "argues benign" vote from a
detection-grade vendor. This runs against the discipline applied everywhere else
in the connector layer, where low/absent signal is **neutral, never affirmative
benign**: `abuseipdb.ts:241-252` *specifically removed* a
`contradicting`-on-no-reports emission because it "tripped the benign-consensus
collapse and buried real minority detections from other vendors (e.g. a genuine
10/91 VirusTotal hit)", and `greynoise.ts` / `openphish.ts` /
`google-safe-browsing.ts` / `circl-hashlookup.ts` follow the same rule.

**Concrete scenario.** On-demand RF enrichment (`enrichmentMode: "lookup"`,
`pullEntityLookup`) of a legitimate-but-low-scored domain (RF score 10) emits a
`contradicting` reputation row, confidence ~0.10. In the scorer this is a
benign-direction vote that can suppress a genuine minority malicious detection
from another vendor — the exact failure the AbuseIPDB change guards against. The
risklist pull path rarely returns low scores; the on-demand lookup path is where
this bites.

**Why not fixed.** Unlike "no reports", an RF risk score is an active
determination, so whether `< 25` should count as affirmative-benign is a genuine
semantics call rather than an obvious bug — and the module header only documents
the `≥65 → supporting` edge, saying nothing about the `contradicting` band.
Worth a deliberate threshold decision (e.g. collapse `contradicting` → `neutral`
for RF, or gate it behind an explicit "RF evidence of benign" signal) rather
than an implicit cutoff.

---

## 4 — LOW (latent): `recencyMultiplier` yields `NaN` for an unparseable `observedAt`, corrupting the whole score to `NaN`

`lib/scoring.ts:285`

```ts
const days = Math.max(0, (now.getTime() - observed) / (1000 * 60 * 60 * 24));
```

`observed = new Date(observedAt).getTime()`. If `observedAt` is unparseable
(`""` or a malformed vendor date), `observed` is `NaN`, so `(now - NaN)` is
`NaN` and **`Math.max(0, NaN)` returns `NaN`, not 0**. Then
`Math.pow(0.5, NaN / halfLife)` and `Math.max(0.1, NaN)` are `NaN`, the factor's
`contribution` is `NaN`, and this flows through `aggregate` → `evidenceDelta` →
`raw` → `score = Math.max(SCORE_MIN, Math.min(SCORE_MAX, NaN)) = NaN`. The
verdict score is silently `NaN`.

The §46 clamp was added to guard *future* dates but not *non-finite* input. The
sibling module `scoring-fresh-clock.ts` (`maxVerdictBearingAssertedAtMs`)
explicitly filters timestamps with `Number.isFinite` precisely because it treats
vendor dates as potentially unparseable, and `selectActiveEvidence` only
validates `assertedAt`, never `observedAt` — so a row with a bad `observedAt`
reaches `recencyMultiplier` unchecked.

**Latent, not yet observed:** it requires a malformed `observedAt` surviving a
connector/ingest boundary. `Evidence.observedAt` is typed as a string but is not
validated to be a parseable date at every entry point, so the propagation to a
`NaN` score is deterministic once a bad value gets in.

**Fix (not applied — findings-only run).** Guard the non-finite case to match
the clamp's philosophy (treat an unparseable/ future date as freshest):

```ts
const ageDays = (now.getTime() - observed) / (1000 * 60 * 60 * 24);
const days = Number.isFinite(ageDays) ? Math.max(0, ageDays) : 0;
```

Add a regression test asserting a row with `observedAt = ""` yields a finite
score.

---

## Checked and refuted (no finding)

- **Tenant isolation — clean.** Connectors never touch Prisma / `getDb` /
  `withTenantContext` directly; ingest is store/callback-based (`runner.ts`,
  `ingest.ts`). The post-ingest outbox (`pending-ingest-enrichment-queue.ts`)
  correctly SELECTs the Tenant registry with bare `prisma` (allowed by
  `tenant_registry_select`) and scopes every `findMany`/write inside
  `withTenantContext(getDb())`, matching §32. `enrichment-health.ts` and the
  shared `withVendorEnrichmentCache` use bare `prisma` against the platform-wide
  `VendorEnrichmentCache`, which is tenant-agnostic by design (§35); the
  `lastFetchedByTenantId` field is metadata only.
- **Missing-source crash in `computeContribution` — already fixed on `dev`.** A
  stale checkout of `main` dereferenced `source.reliability` with no guard;
  `dev` resolves it via `const resolved = source ?? missingSourceStub(...)`
  (`scoring.ts:334`). Noted so it isn't re-reported.
- **HTTP timeouts present everywhere.** `runner.ts` injects
  `AbortSignal.timeout(60s)` when the caller passes none; `source-timeout.ts`
  caps each vendor; NVD/EPSS use a 20s per-request timeout combined with the
  caller signal (`fetch-reference.ts`); the orchestrator bounds CVE resolution
  at 8s.
- **In-memory maps are capped or intentional.** `staging-cache.ts` is hard-capped
  at 2000 entries with FIFO eviction; `vendor-api-budget.ts` counters and the
  in-flight coalesce map are prototype-scoped and documented.
- **Corpus / detonation claim wiring is guarded.** The §44/§45 prefix and
  `CORPUS_ID_TO_KIND` mappings in `enrichment/evidence.ts` are present and
  covered by `tests/enrichment-wiring-consistency.test.ts`.
- **Evidence externalId cross-source collisions** can't happen — every adapter
  vendor-namespaces its externalId and `external-evidence-id.ts` appends a
  raw-value digest to stay injective.
- **Empty catches** in `shodan` / `crt-sh` / `circl-hashlookup` / `hatching-triage`
  JSON-parse paths are documented miss-is-silence handling (fall back to `[]`),
  not silent data loss.
- Fixture fallback when no API key, corpus-first with live fallback, and
  localStorage-instead-of-backend are intentional prototype patterns — not
  reported.
