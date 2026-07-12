# Threat Intelligence Platform — Project Instructions

This file is the living context for Claude Code sessions in this repo. Keep it
short; promote ephemeral decisions to `docs/decisions.md` rather than letting
this file bloat.

The authoritative product spec is `docs/design.docx`. This file synthesizes
what matters for day-to-day work plus everything that's been shipped. The
phased roadmap lives at `docs/roadmap.md` — revisit quarterly, and pull
single items into plan mode when it's time to ship them.

The project board lives at <https://github.com/users/JaytlinRepo/projects/2>
("Threat Intel Platform Roadmap"). Every roadmap item is a GitHub issue
labeled `phase-a` / `phase-b` / `phase-c` and `size:S/M/L`. When you start a
piece of work, move its card from its phase column to **🔨 In Progress**;
when the PR lands, move it to **✅ Done** and close the issue.

---

## Plan before implementing

**Before any non-trivial work, enter plan mode first.** This is a hard rule
for this repo, not a soft preference. Use Claude Code's `EnterPlanMode` tool
to produce a written plan, get explicit user approval via `ExitPlanMode`,
*then* implement.

**Use plan mode when:**

- Adding a new feature or surface (anything that ships a new route, panel, or
  domain concept)
- Refactors that touch more than 2–3 files
- Schema or store-mutation changes
- Anything that could be done multiple reasonable ways (UI shape, data flow,
  storage choice)
- Anything that touches the architectural commitments (RBAC, validation,
  evidence model, scoring, isolation, no-AI-summaries — see the next section)

**Skip plan mode when:**

- Single-line fixes (typos, obvious bugs, copy edits)
- Adding a comment or docstring
- Tightening a CSS class or a single Tailwind utility
- The user gave a fully specified instruction with no ambiguity ("rename X to
  Y in this file")
- Strictly research / read-only investigation

**What the plan should contain:**

1. The user-facing goal in one sentence
2. The files that will change, with the role of each
3. The data-model or store-mutation shape (if any)
4. The discipline tests from `docs/decisions.md` — does this preserve no-bare
   indicators, two-role RBAC, structured-record-as-default, etc.?
5. The verification steps (tests to add, typecheck, manual checks)

After implementation, run `npm test && npm run typecheck` before committing.
If the plan turns out to be wrong mid-implementation, stop and re-plan
rather than improvising.

---

## What this product is

An **enterprise threat-intelligence platform** for security operations and CTI
teams at large regulated organizations. Positioned against ThreatConnect,
Anomali ThreatStream, and Recorded Future's platform layer — with deliberately
narrower scope and a sharper commitment to data quality, evidence rigor, and
tenant isolation.

- **Target buyer:** financial services, healthcare, energy, defense,
  government, large commercial. 3+ CTI analysts, mature detection stack,
  engineering capacity. ~2,000–4,000 organizations globally.
- **Pricing envelope:** $120K–$800K+ ACV. Below ~$120K, per-tenant Azure
  infrastructure cost erodes margin.
- **Buyer demographic skews 45–60.** Type and contrast decisions reflect this
  (see §9 of `docs/decisions.md`).
- **Not a managed service.** Customers bring their own analysts, feeds, and
  detection stack. We sell the operational layer they plug into.

---

## The six architectural commitments

These are the principles to test every design decision against. Each one is
also a defensive moat — competitors can't easily retrofit them. Violating any
of these is the kind of change that needs explicit reconsideration, not a
casual refactor.

1. **No bare indicators.** Every submission — UI, API, feed, bulk — must carry
   minimum analytical context. Validation runs at every entry point regardless
   of role. There is no submit-without-context path.
2. **Evidence is first-class.** Typed, sourced, timestamped, immutable,
   append-only. Verdicts are *computed* from evidence, not applied as tags.
   Supersedes (does not update) prior evidence. Chain of custody preserved.
3. **Closed-loop disposition.** Every detection-stack integration is
   bidirectional. Indicators get pushed; encounter telemetry gets pulled back.
   Bypass causes are categorized automatically (deployment_failure,
   coverage_gap, timing_gap, control_failure, policy_override).
4. **Code-first automation, no visual playbooks.** Orchestration is core
   platform behavior. Customers write code against a typed event stream for
   custom logic. No drag-and-drop workflow builder.
5. **Strict per-tenant isolation.** Each customer gets a dedicated Azure
   subscription, customer-managed keys, no cross-customer data plane.
   No shared enrichment cache, no cross-tenant ML training.
6. **Data presentation, not AI summaries.** The platform shows clean,
   well-organized data. It does NOT generate narrative briefings, AI-written
   explanations, or autonomous analytical claims. LLMs are used only for
   bounded coach / parser tasks where the analyst sees and decides on every
   output.

**Bonus principle:** *relevance over volume* (§2.7 of the doc). Curated
defaults; mass scanners and internet background noise are visually labeled and
de-emphasized regardless of how many feeds tagged them.

---

## Tech stack

- **Framework:** Next.js 14 (App Router) + TypeScript
- **Styling:** TailwindCSS + shadcn/ui primitives (Radix under the hood)
- **State:** Zustand (`lib/store.ts`) — in-memory, seeded from `lib/seed.ts`
- **Visualizations:** SVG hand-rolled (sparklines, particle globe, disposition
  chart, completeness gauge, graph layout). No vendor chart library.
- **Auth:** mocked login at `/login`; persona switching via avatar dropdown
- **No backend yet.** The prototype runs on seeded data. `.env.example`
  documents every external API key a production deploy would need.

---

## Repository map

```
app/(app)/                  ← authenticated app surfaces
├── home/                   ← analyst dashboard (24h view, queue, your-work)
├── workbench/              ← where work happens
│   ├── (global search bar in layout — bar lives here, not in /search)
│   ├── triage/             ← 6 distinct queues (bypass first)
│   ├── indicators/         ← inventory + detail panel
│   ├── cases/              ← list + detail panel (6 resolution states)
│   ├── search/             ← 3-layer search (NL + facets + structured)
│   └── submit/             ← three-layer validation + coach
├── intelligence/           ← reference + context
│   ├── threat-groups/      ← list + record page (graph is reachable here)
│   ├── clusters/           ← infrastructure / behavioral / source groupings
│   ├── sources/            ← per-source reliability
│   ├── requirements/       ← intelligence requirements (PIRs)
│   └── graph/              ← spatial lens — NO NAV ENTRY, reachable via ?focal=
└── profile/                ← "My account" umbrella
    ├── account/            ← profile (name, position title, role)
    ├── notifications/      ← personal preferences
    ├── api-keys/           ← per-vendor TI credentials + personal tokens
    ├── submit-indicator/   ← single-indicator submit with vendor enrichment
    ├── activity/           ← platform event log (filterable)
    ├── consortium/         ← optional multi-partner hub (admin)
    ├── integrations/       ← admin: connectors hub
    ├── service-principals/ ← admin: non-human API access
    ├── webhooks/           ← admin: outbound notifications
    ├── identity/           ← admin: IdP + SCIM + group→role
    └── audit/              ← admin: audit log viewer

lib/
├── types.ts                ← all data shapes (Indicator, Evidence, Verdict, etc.)
├── persistence/            ← Phase B repositories (server-only via actions)
│   ├── mappers.ts          ← Prisma row ↔ domain types
│   ├── actions.ts          ← server actions
│   ├── repositories/       ← tenant, indicators
│   └── store-sync.ts       ← client mutation sync
├── db/client.ts            ← Prisma singleton
├── seed.ts                 ← deterministic seeded data (no Math.random in render)
├── store.ts                ← Zustand store + mutations + memoized hooks
├── scoring.ts              ← three-layer verdict computation
├── rbac.ts                 ← two-role permission model (User / Admin)
├── validation.ts           ← submission three-layer validation
├── coach.ts                ← LLM-as-coach assessment (deterministic stand-in)
├── case-templates.ts       ← 5 case-pattern templates (phishing, ransomware, …)
├── clusters.ts             ← computed groupings (§13.7)
├── search-query.ts         ← NL → structured query parser (deterministic)
├── export.ts               ← CSV + Excel serializers
├── relevance.ts            ← per-indicator relevance scoring
├── connectors/             ← adapter framework (pull/push, NormalizedClaim)
│   └── fixtures/           ← canonical mock vendor API response shapes
├── enrichment/               ← on-submit + on-demand vendor enrichment
│   ├── orchestrator.ts     ← enrichIndicator() — GN + VT today
│   ├── apply.ts            ← merge hints + idempotent evidence attach
│   ├── evidence.ts         ← NormalizedClaim → Evidence
│   ├── format.ts           ← display + storage DTOs
│   └── vendor-contracts.ts ← mock HTTP → adapter → display → storage tests
├── integration-credentials.ts ← per-vendor vault (localStorage prototype)
└── utils.ts                ← cn(), relativeTime(), pct(), …

components/
├── design-system/          ← ScoreChip, RelationshipLine, SourcePill, …
├── verdict/                ← VerdictDecomposition (three layers, collapsible)
├── enrichment/             ← SourceResourcesView (shared vendor claim UI)
├── indicators/             ← IndicatorEnrichmentSection (detail refresh)
├── triage/                 ← TriageRow, queue surfaces
├── coach/                  ← CoachPanel for submission flow
├── export/                 ← ExportMenu (CSV / Excel dropdown)
├── shell/                  ← AvatarMenu, top nav, search shell
└── ui/                     ← shadcn primitives (button, input, etc.)

docs/
├── design.docx             ← authoritative product spec
├── decisions.md            ← decision log (rationale that should survive sessions)
├── maze-design-analysis.md ← reference for the visual direction
└── screenshots/
```

---

## Data model (high level)

The core entities (full type definitions in `lib/types.ts`):

- **Indicator** — IP, domain, URL, hash, email. Carries `state` (provisional /
  published / deprecated), `activityClass`, `sensitivity` (TLP), threat-group
  + campaign attribution arrays, internal-observation flag, mass-scanner flag.
- **Evidence** — typed, immutable claim about an indicator (or group /
  campaign). `claimType` enum is closed-vocabulary (resolution, whois_record,
  sandbox_detonation, reputation_assertion, sigma_match, yara_match,
  network_telemetry, human_analyst_assertion, etc.). Carries source,
  observed_at, asserted_at, supersedes pointer, isTransitive flag.
- **Verdict** — computed output. Score 0–100 + uncertainty interval +
  completeness % + full three-layer decomposition (per-evidence factors →
  aggregation breakdown → assembly math). Recomputable when evidence changes.
- **Disposition** — what happened when the indicator met the customer's
  environment. Outcome (blocked / bypassed / no_encounter / false_positive)
  with bypass cause categorized.
- **Case** — analytical workspace. Six resolution states (open / suspended /
  resolved_true_positive / resolved_false_positive / resolved_benign_true /
  resolved_scope_changed / cold). Severity, assignedTo, collaborators,
  observers, template, summary, notes (with @mentions), actions, timeline.
- **ThreatGroup** — canonical with aliases. APT29 = Cozy Bear = Midnight
  Blizzard collapses to one record with all aliases preserved.
- **Campaign / IntelligenceRequirement / Source** — supporting entities.
- **Integration / ServicePrincipal / WebhookSubscription / AuditDestination /
  IdpConfig** — plumbing.

---

## RBAC — three roles

`lib/types.ts`: `type Role = "user" | "admin" | "developer"`.

- **User** — full operational access. Submit, bulk submit, promote provisional,
  deprecate, contribute evidence, work cases, mark dispositions, override
  validation warnings, read own audit log.
- **Developer** — same operational access as User, plus the Developers catalog
  (`/profile/developers`) for tenant REST API endpoints.
- **Admin** — User + configuration: integration.configure, service_principal.manage,
  user.manage, settings.write, audit.read_team / audit.read_all.

The doc's five-tier vocabulary (Viewer / Analyst / Senior Analyst / CTI Lead /
Admin) is collapsed deliberately. See `docs/decisions.md §7` and §22.

**Position title** is a separate, free-text identity field on `/profile/account`
("Senior Threat Intelligence Analyst", "Director, Security Operations"). It
describes the job; the role controls permissions. Don't conflate them.

---

## What's shipped

### Operational surfaces
- **Home** — 24-hour analyst view with disposition outcomes chart, your-work
  card, source signals chip, calibration card. Personal state, not
  role-specific landing.
- **Live activity dashboard** (`/dashboards?view=live`) — visual prioritization
  of top indicators (severity tiles, ranked indicator list, disposition outcomes
  chart). Replaces the deleted `/workbench/triage` queues; the indicators-first
  restructure (decisions §11) folded the "what's malicious now" surface into
  the dashboard.
- **Indicator inventory + detail panel** — score chip, three-layer verdict
  decomposition (per-evidence → aggregation → assembly), evidence list,
  disposition history, associations. **Source resources** section with
  **Refresh from sources** (GreyNoise + VirusTotal when keys configured).
- **Submission** — three-layer validation (schema, content quality,
  completeness gap detection after vendor enrichment) + LLM-as-coach side
  panel. Queries configured vendors before gap questions; attaches vendor
  evidence on submit — presents source resources, not platform conclusions.
- **Cases** — six resolution states, severity, templates (phishing,
  ransomware, nation-state, supply chain, insider threat), inline notes with
  @mention rendering, actions panel, evidence timeline.
- **Search** — three bidirectional layers (smart NL bar + facet panel +
  structured query view); bar is persistent in the workbench layout and
  URL-driven (`?q=`); CSV/Excel export on results.

### Intelligence (reference / context)
- **Threat groups list + record** — entity record with aliases, campaigns,
  indicators, contributing sources, related cases. **"See in graph view"
  button reaches the graph; the graph itself has no nav entry.**
- **Infrastructure clusters** — three kinds (infrastructure / behavioral /
  source) materialized as their own entities at `/intelligence/clusters/`.
- **Graph view** — spatial lens reachable only from records. Default layout
  is "attribution chain"; alternates ("Grouped by activity", "Spread out")
  behind a `Layout ▾` dropdown. Plain-language relationship chips.
- **Sources / Intelligence requirements** — supporting reference views.

### Configuration (admin)
- **Connectors hub** — 13 seeded integrations across D&R (Splunk ES, Defender
  XDR, Panorama, Proofpoint, Zscaler, Cisco Umbrella, …) and threat-intel
  feeds (Mandiant, Recorded Future, AlienVault OTX, VirusTotal, GreyNoise,
  Triage, Sector ISAC, …). Health summary, sync events, bypass-cause mapping.
- **Add connector wizard** — 19-kind catalog with per-kind env-var hints.
- **Service principals** — non-human API access with one-time secret reveal.
- **Webhooks** — outbound subscriptions, 10 event types, HMAC-signed.
- **Identity provider** — singleton config, SCIM, group→role mappings.
- **Audit destination** — where audit events mirror (Azure Log Analytics
  default; Splunk HEC / CloudWatch / Datadog catalogued).

### Personal
- **My account** — single umbrella. Profile (name + free-text position title,
  editable), notifications, **API keys** (per-vendor TI credentials with
  masked fields + personal platform tokens). Sidebar groups Integrations +
  Platform for admins.

### Vendor enrichment (decisions §13)
- **On submit** — `enrichIndicator()` after validation; `EnrichmentPanel` shows
  per-vendor claims; gaps run after enrichment fills technical slots.
- **On indicator detail** — refresh re-queries sources; `applyIndicatorEnrichment`
  appends idempotent evidence; `indicator.enriched` in activity log.
- **Contracts** — `vendor-api-responses.ts` + `vendor-contracts.ts` test the
  full pipeline without live HTTP.

### Phase B (in progress)
- **Production DB target:** Azure Database for PostgreSQL Flexible Server (see `docs/phase-b.md`).
- **Repository layer:** `lib/persistence/` — mappers, tenant + indicator repos, server actions.
- **Client sync:** `store-sync.ts` + `PersistenceHydrator` when `USE_PERSISTENCE=1`.
- **Next:** cases, integrations, connector ingest; Entra SSO.

---

## Design system rules

These are mechanical — don't violate them per-page; if a rule isn't working,
discuss raising the bar globally.

- **Type sizes:** floor at 11px (rare). Body: 13–15px. Headings: 18–32px.
  The 2026-05-14 readability pass elevated the bottom of this scale.
- **Light-on-dark text opacity:** floor at `/65` for hints; `/70` for body
  secondary text; `/55` only for decorative dividers (the `·` dots). Anything
  below `/55` is an accident.
- **Score chip / completeness gauge / source pill / status pill** — defined
  once in `components/design-system/`, used everywhere. Do not reimplement.
- **Primary color** is `#D6D8D8` (light grey). Severity colors: red, amber,
  emerald, sky, violet (Tailwind 300/400 tier).
- **Calm density** — every screen answers one analytical question. Secondary
  info lives in expansion regions, not competing panels.
- **No `Math.random()` in render** — non-deterministic output breaks SSR. All
  mock variation comes from module-scope seeded constants.

---

## Naming conventions

The goal: a reader unfamiliar with the file should understand what a name
refers to within seconds. Code is read far more than it's written; bias every
naming decision toward the reader.

### Variables

- **Use full domain words.** `indicator`, `evidence`, `threatGroup`, `case_`
  (the variable, since `case` is a JS reserved word), `verdict` — not `i`,
  `e`, `tg`, `c`, `v`.
- **Single-letter names are allowed only in tight, conventional scopes** —
  array iteration (`map((i) => ...)`), reducers, math formulas (`r`, `θ`),
  the standard `e` for event handlers, the standard `s` for Zustand
  selectors. Anything longer than three lines uses the full word.
- **Booleans start with `is`, `has`, `can`, `should`, or `was`.** `isPaused`,
  `hasInternal`, `canPromote`, `shouldRender`, `wasOverridden`. Not
  `paused: boolean`, not `internalFlag: boolean`.
- **Collections are plural.** `indicators`, `evidence` (already plural mass
  noun — fine), `cases`, `caseIndicators` for "indicators belonging to this
  case". A single item drops the `s`: `indicator`.
- **Maps/dictionaries spell the lookup direction.** `sourceById`,
  `indicatorByValue`, `evidenceByIndicator` — not `sources` (which would
  imply a list), not `sourceMap` (which doesn't say what the key is).

### Functions

- **Verb + noun.** `computeVerdict()`, `appendAudit()`, `assessNarrative()`,
  `buildGraph()`, `executeQuery()`. The function name should answer "what
  does this do?" without reading the body.
- **Use the right verb.**
  - `compute` / `derive` — pure, no side effects, returns a value
  - `build` / `make` — constructs a new entity, no side effects
  - `get` — looks up an existing entity
  - `set` / `update` / `append` — mutates state, has side effects
  - `is` / `has` / `can` — returns boolean
  - `format` / `render` — produces a display string
- **Don't lie about side effects.** A function named `getX()` that mutates
  state is a bug waiting to happen. If it mutates, name it `updateX()` or
  `setX()`.
- **React hooks start with `use`.** `useStore`, `useSourcesMap`,
  `useEvidenceFor`. This isn't optional — the linter enforces it.
- **Test fixtures start with `make`.** `makeIndicator`, `makeEvidence`,
  `makeThreatGroup`. They're constructors that hand back a deterministic
  shape; never use `create*` (reserves that prefix for real mutations).

### Types and enums

- **Type names are PascalCase nouns.** `Indicator`, `Evidence`, `Verdict`,
  `CaseStatus`, `AggregationBreakdown`. Never `IndicatorType` for the
  *thing*; that name belongs to the enum of indicator categories.
- **Enum values are `snake_case`** to match the design doc's vocabulary
  exactly (`c2`, `phishing_infrastructure`, `resolved_true_positive`). When
  rendering, replace underscores with spaces — don't rename the value.
- **Plurals belong to collections, not types.** The type is `Indicator`; an
  array of them is `Indicator[]` or `indicators`. There is no
  `Indicators` type.

### Files

- **Lib modules: kebab-case.** `lib/search-query.ts`, `lib/case-templates.ts`,
  `lib/coach.ts`. One module = one file = one cohesive concept.
- **Route segments: kebab-case URL paths.** `/intelligence/threat-groups/`,
  `/ops/audit-destination/`. The folder name matches the URL.
- **Component files: kebab-case.** `components/coach/coach-panel.tsx`,
  `components/export/export-menu.tsx`. The exported component itself stays
  PascalCase (`CoachPanel`, `ExportMenu`).
- **Test files: mirror the module.** `lib/scoring.ts` → `tests/scoring.test.ts`.

### Things that don't belong in names

- **Type suffixes that the type system already enforces.** Don't name a
  variable `indicatorObj`, `evidenceList`, or `casesArray`. The TypeScript
  type already says what shape it is.
- **Hungarian notation.** No `sName`, `bIsActive`, `iCount`.
- **Project / domain abbreviations.** Spell out `indicator` even though it's
  long. Don't abbreviate to `ind`, `idc`, `ioc` unless the larger codebase
  already does (which it doesn't — and shouldn't start).
- **Vague names.** `data`, `info`, `result`, `value`, `item`, `thing` — name
  what it actually is. A function whose return is `data` is hiding what it
  returns.

### When in doubt

If you can't decide between two names, pick the longer / more explicit one.
The cost of typing five extra characters is one second; the cost of a
confused reader six months later is much higher.

---

## Code quality rules

These are the rules a senior reviewer would block a PR on. They're written so
the answer to "is this OK?" is mechanical, not a judgment call. If a rule
feels too strict for a specific case, write the exception into
`docs/decisions.md` and move on — don't quietly bend it.

### Function and file size

- **A function should fit on one screen** — roughly 50 lines. Longer than
  that and you're hiding logic; extract a helper with a name that explains
  the chunk.
- **A file longer than ~400 lines** is a signal to split. Co-locate related
  functions, but split when concerns diverge. The big offenders right now
  are `lib/seed.ts` (acceptable — it's data) and a few `page.tsx` files
  (extract into co-located components when they grow).
- **One concept per file.** `lib/scoring.ts` does scoring. If you find
  yourself adding case-template logic to it, you're in the wrong file.

### Comments and TODOs

The default is **no comment**. A comment is an admission that the code
couldn't speak for itself. Most of the time the right move is to rename a
variable, extract a helper, or restructure the function until the comment
isn't needed.

- **Don't comment what the code already says.** `// increment the counter`
  above `counter++` is noise. If you find yourself writing one of these,
  delete it; if the code is unclear without it, fix the code instead.
- **File-level docstrings are useful** — a short paragraph at the top
  saying what the file is for orients a new reader. Keep them under ~6
  lines and don't restate the imports.
- **Inline comments only when the code is genuinely opaque despite good
  naming.** Acceptable cases: workarounds for library bugs, non-obvious
  constraints ("must run before X loads"), "this looks wrong but is
  right" moments, or a deliberate spec mapping that wouldn't be guessable
  from reading the function. Otherwise, leave it out.
- **`§N.N` spec references are optional shorthand**, not a documentation
  requirement. Use them when the mapping to `docs/design.docx` is
  non-obvious and would save the next reader a search. Don't sprinkle
  them on every function that touches the spec.
- **TODOs need an owner or a ticket.** `// TODO(jay): wire bedrock` is OK.
  `// TODO: fix this` is lying about completeness. If you can't name an
  owner, just do the work — or delete the TODO and the code path with it.
- **Delete commented-out code.** Git remembers. Nobody else needs to.

The test is: would a comment still be necessary if you renamed the
variables and extracted the right helpers? If the answer is no, fix the
code, not the documentation.

### Types and errors

- **No `any`.** Use `unknown` + a type guard when you genuinely don't know
  the shape. If you're casting away types, you're moving the bug from
  compile time to runtime.
- **No `// @ts-ignore` or `// @ts-expect-error` without a one-line comment**
  explaining what TypeScript got wrong and why a fix isn't possible. An
  unjustified ignore is a deferred bug.
- **Validate at boundaries** — user input, external API responses, file
  imports, query params. Trust types inside the boundary. Don't sprinkle
  defensive checks where the type system already guarantees safety.
- **Throw `Error` instances** with descriptive messages. Never throw strings
  or plain objects. The stack trace matters when something fails in
  production.
- **Don't swallow errors.** A bare `try { ... } catch {}` is a silent
  failure waiting to be a 3 a.m. page. Catch only what you can handle, log
  what you can't.

### State and side effects

- **Derive, don't store.** If two pieces of state can disagree, only one is
  the source of truth. A piece of derived state in the store (e.g.,
  `caseCount` alongside `cases`) is an invitation for drift.
- **Store mutations stay immutable.** Never `.push()`, `.splice()`, or
  reassign properties on store state. Always return new arrays/objects from
  Zustand setters. See the Zustand store contract below.
- **No side effects in render.** `useEffect` is for side effects; render is
  for derivation. A `console.log` in the body of a component fires on every
  render — that's almost always a bug.
- **`useMemo` only when you've measured a problem** or the dependency is
  itself a memoized hook (like Zustand selectors that return derived
  arrays). Premature memoization adds noise without measurable benefit.

### Imports and magic values

- **Import order:** external packages → internal aliases (`@/lib`,
  `@/components`) → relative paths (`./fixtures`). Test files put
  `vitest` imports first. The eslint config enforces some of this; keep
  the convention even where it doesn't.
- **No re-export barrels** that hide what's actually loaded. `import { X }
  from "@/lib"` reading from a 50-line `index.ts` is harder to trace than
  `import { X } from "@/lib/x"`. Make every import path say what it loads.
- **Named constants for magic values.** A `90` or `"published"` appearing
  in two or more places gets named at module scope:
  `const RECENCY_HALF_LIFE_DAYS = 90`. The exception is values used once
  and self-evident from context.
- **No new dependencies for one helper.** If 10 lines of stdlib code do the
  job, write the 10 lines. Each new dep is supply-chain surface, bundle
  weight, and a future breaking change.

### Tests as documentation

- **Test names describe behavior, not implementation.** `"applies the 0.4×
  transitive penalty"` ✓. `"calls computeContribution with isTransitive
  true"` ✗.
- **One behavior per `it()` block.** Multiple `expect()` calls for the
  *same* behavior is fine; testing two unrelated things in one block is
  two separate tests.
- **Don't mock what you can use directly.** We have a real Zustand store,
  real fixtures, and a deterministic seed. Mock only when the real thing
  has side effects you can't tolerate (network, time, randomness).
- **The contract is the test, not the implementation.** When you refactor a
  function, the tests should pass without modification. If they don't, the
  test was testing the implementation.

### Git hygiene

- **One logical change per commit.** If you can't describe a commit in one
  sentence, it's two commits. The diff of a refactor + a new feature is
  unreviewable; split them.
- **Commit messages explain why, not what.** The diff shows what. A good
  commit message reads usefully six months later — name the problem the
  change solves, not the lines it touches.
- **Don't push WIP to main.** If it doesn't compile or test clean, branch.
- **Read your own diff before pushing.** Half the bugs that would have
  shipped surface in self-review. `git diff origin/main` before every
  `git push`.

### Refactor with restraint

- **The boy-scout rule is bounded.** Leave the file cleaner than you found
  it — by *one* small improvement, not by rewriting an adjacent component.
  Drive-by refactors expand PR review scope and hide the actual change.
- **Don't refactor speculatively.** Three similar lines of code beats a
  premature abstraction with one current caller. Wait for the third copy
  before extracting.
- **Deletion is the highest-leverage edit.** If you can remove code without
  losing a guarantee, remove it. The system prompt's "subtract first,
  restructure later" applies to code too, not just UI.

---

## Working contracts

### Zustand store contract

Selectors that return fresh arrays/objects on every call trigger infinite
re-renders under Zustand's `Object.is` equality. The pattern:

```ts
// ❌ this re-renders forever
const filtered = useStore((s) => s.indicators.filter(...));

// ✅ this is stable
const indicators = useStore((s) => s.indicators);
const filtered = useMemo(() => indicators.filter(...), [indicators]);
```

Memoized hooks for the common derivations are in `lib/store.ts`:
`useSourcesMap()`, `useEvidenceFor(id)`, `useSyncEventsFor(integrationId)`.

### Audit logging

Every mutation that affects data state should write an audit entry via
`appendAudit({ actorId, actorKind, action, resourceKind, resourceId,
justification? })`. AuditAction is a closed enum in `lib/types.ts` — extend
it when adding a new mutation; don't reuse near-fits.

### URL state for filterable surfaces

Indicators, cases, search — selected-item state lives in URL search params
(`?selected=<id>`, `?q=<query>`, `?focal=<id>`), not component state. Deep
links and the browser back button keep working.

---

## Before every commit

```bash
npm run typecheck    # tsc --noEmit
npm test             # vitest run — 124 tests covering lib/*
```

Both must be clean. If you break either, fix it before committing — don't push
and hope the next session catches it. Use `npm run test:watch` while writing
new lib code to keep the suite green.

### What's covered

Tests live in `tests/` and use Vitest (config at `vitest.config.mts`). The
suite covers the pure-logic modules in `lib/` — the modules whose behavior
the platform's claims (verdict transparency, RBAC contract, NL-to-query,
submission validation) actually rest on.

- `tests/scoring.test.ts` — three-layer verdict math: per-evidence
  contributions (sign, weight, recency, transitive penalty), aggregation
  (independence weighting, disagreement), assembly (base + evidence + internal
  bonus + mass-scanner ceiling + completeness flag), bucket mapping
- `tests/rbac.test.ts` — User vs Admin permission boundaries (every action
  asserted, both grant and deny)
- `tests/search-query.test.ts` — NL parser bindings (`high confidence` →
  `score:>=70`, `last 24h`, `internally observed`, mass-scanner, indicator
  types, ambiguous `tor`), structured-query renderer, executeQuery filters
- `tests/validation.test.ts` — three-layer submission validation: schema
  (matchesType for IP/domain/hash/url/email), content quality (placeholder /
  too-short / low-entropy / missing-where), gap detection, canProceed gate
- `tests/clusters.test.ts` — infrastructure / behavioral / source cluster
  formation conditions
- `tests/coach.test.ts` — narrative assessment: insufficient handling,
  coverage flags, threat-group + malware reference resolution, scoring monotonicity
- `tests/export.test.ts` — CSV (BOM, escaping, null handling), Excel HTML
  (sheet name, HTML escaping), filename stamping, indicator columns shape
- `tests/case-templates.test.ts` — 5 templates, default severities, ATT&CK
  technique tags
- `tests/utils.test.ts` — cn(), pct(), relativeTime(), bucketColor()

Shared fixtures live in `tests/fixtures.ts` (`makeIndicator`, `makeEvidence`,
`makeSource`, `makeThreatGroup`, fixed `NOW`).

### When adding a new lib module

Co-locate a `*.test.ts` alongside it (or in `tests/`). Don't add coverage to
React component files yet — the test environment is `node` (no jsdom). When
component tests get added, opt in per-file with the `/** @vitest-environment
jsdom */` directive at the top of the file.

---

## Decision log

Substantive design decisions go in `docs/decisions.md`, not in this file. The
bar for an entry there is "likely to be re-litigated if not written down."
Current sections:

1. Personal state vs role-specific landing
2. Sequencing UI changes (subtract first)
3. Two-question Home page (operational + personal, distinguished)
4. Inline panel-reveal vs full-page navigation
5. Integrations surface scope
6. Open gaps documented for the next pass
7. RBAC collapsed from five tiers to two
8. "My account" is the umbrella; profile and settings live inside it
9. Readability floor for the 40–65 buyer
10. The graph view has no nav entry

---

## Agent notes

Implementation ideas and future work that belong in agent context — not on
product surfaces (see no-AI-summaries commitment).

### AI-assisted indicator curation (deferred)

Indicator **description** and **tags** are analyst-editable on the Overview
tab (`components/indicators/indicator-curation-fields.tsx`,
`updateIndicator` in `lib/store.ts`). A future pass may use an LLM to **draft**
descriptions and tags from indicator value, evidence, attribution, activity
class, and cluster context. Generated text must land as **proposals** in those
fields for analyst review — never auto-published without explicit accept.
Do not add UI callouts or “coming soon” banners for this; ship it as a real
workflow when scoped.

### Tag library & typeahead

`lib/tag-library.ts` holds the seeded open-source tag vocabulary (MISP-style
actor slugs, MITRE tactic motifs, OTX/abuse.ch community labels) merged with
tags already used on tenant indicators. `predictTags()` powers typeahead in
`EditableIndicatorTags`. Extend `OPEN_SOURCE_TAG_LIBRARY` when adding new
taxonomy sources; production may sync from MISP galaxies / ATT&CK over HTTP.

### Threat-intel vendor MCP plugins (later idea)

The Stripe Cursor plugin pattern (auth once → MCP tools just work) is a strong
fit for TI vendors: VirusTotal, GreyNoise, AbuseIPDB, Mandiant, etc. An MCP
layer could sit above the existing connector / enrichment adapters and emit
the same `NormalizedClaim` shapes — usable from Cursor or any MCP client, and
optionally from in-app agent rails, without reinventing vendor HTTP.

Back-pocket only: Phase C / platform-adjacent distribution surface (“TI tools
in the IDE”), not a near-term product commitment. Do not build until scoped.

---

## What to defer / not invent

Per `docs/decisions.md §6`, the following are explicitly deferred because the
prototype doesn't have the underlying event log / history to support them
honestly:

- Per-user activity changelog ("what changed since you last looked")
- Source-reliability change deltas with magnitude
- Score-vs-disposition feedback-loop calibration UI

If asked to build one of these, build the event log first or say no — don't
invent mock activity.
