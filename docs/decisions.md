# Decisions

A small log of judgment calls made during the build, written down so the rationale survives across sessions. Each entry is the call, the reason, and what would change it.

The bar for an entry is: a decision that's likely to be re-litigated if it's not written down. Style preferences and one-off implementation choices don't need to live here — those are in code comments.

---

## 1 · Personal state on Home is allowed; role-specific landing pages are not

**Date:** 2026-05-14

**The call:** the Home page is allowed to react to *who the logged-in user is* — show their assigned cases, their pending peer reviews, their submission quality. The page is **not** allowed to be a different shape per role (e.g., a CTI-Lead-specific landing distinct from an Analyst-specific landing).

**The distinction that matters:**

- **Personal state** — one page, same shape, different *data* based on the current user. A Senior Analyst sees their own cases here; a CTI Lead sees their own cases here. Same component, same layout, different rows.
- **Role-specific landing** — different *pages* for different roles. CTI Lead's home is operational; Analyst's home is triage; Viewer's home is reference. Distinct shells, distinct components.

Personal state is built. Role-specific landing is deferred until there's user evidence justifying the complexity.

**Why this matters:**

This was raised when the "Your work" card was proposed. It's adjacent enough to role-specific landing that without writing this down, future feedback like "make the page a bit more personal for CTI leads" can slide the codebase from a single page-with-personal-data into a per-role shell without anyone making that decision deliberately.

**What would flip this:**

Specific, repeated user feedback that the same page is fundamentally wrong for two different roles — not just "needs different data" but "needs different *structure*." E.g., if CTI leads consistently say the queue itself is the wrong focal point for them and they need a team-throughput dashboard instead. That would be evidence to invest in role-specific shells. Without that evidence, every "personalize this" request gets answered with personal-state inside the same page.

**Concretely shipped:**

- `app/(app)/home/page.tsx` renders the same component tree for every authenticated user.
- Cards inside the page may conditionally render based on role (e.g., the Team Quality card is for CTI Lead + Admin only). That's allowed — it's hiding a card, not switching the shell.
- The Your Work card is the same component for an Analyst and a CTI Lead; the data inside it just shows their own work.

---

## 2 · Sequencing UI changes: subtract first, restructure later, add deliberately

**Date:** 2026-05-14

**The call:** when a UI surface is over-dense, cut content before changing structure. Reassess after the cut. Only then add new content.

**Why this matters:**

Across a recent dashboard pass on the Home page, cards were added to the right rail reactively in response to feedback. None were ever removed. The rail accumulated six near-identical cards that no longer had visual hierarchy. The instinctive fix was "split it into two columns" — but that would have produced two cluttered columns instead of one. The actual fix was to cut the cards that weren't earning their space (the Why-this-ranking card was static principle text occupying right-rail real estate; the Calibration card had a descriptive paragraph that belonged in a tooltip).

**The meta-rule:** every "add X" should come paired with "and what comes out." If nothing comes out, the addition has to justify itself against doing nothing.

**Order for any future UI density complaint:**

1. **Subtract first.** Cut things that don't earn their space. Pure removal is the safest move because nothing depends on these being big.
2. **Reassess.** With the dead weight gone, the structural problem you thought you had may not exist anymore. Don't restructure preemptively.
3. **Add deliberately.** Only after the surface is clean. Add into clean space, not pile onto a full surface.
4. **Structural changes are last.** Multi-column rails, panel splits, drawer extractions — these come after you've proven the surface still needs them post-subtraction.

This is written down because the natural instinct is to do all four simultaneously when reviewing a busy page, and that order makes it impossible to know which move actually fixed the problem.

---

## 3 · Single-column right rail on Home (for now)

**Date:** 2026-05-14

**The call:** the Home page's right rail stays a single column.

**Why this matters:**

After the cuts in decision #2, the rail carries three real cards (Your Work, Active IRs, Disposition) plus two slim accents (Source signals chip, Calibration). For most users that's five items at most — fine as a stack. The two-column proposal was solving the symptoms of the bloat in decision #2, not a genuine layout problem.

**What would flip this:**

If the rail accumulates back to seven or more items and the average user is scrolling past the disposition card to reach Calibration. Then the structural change becomes warranted. Until then it's premature.

---

## 4 · Queue rows are read-only on Home; triage actions live in Workbench

**Date:** 2026-05-14

**The call:** clicking a queue row on Home opens the indicator in Workbench. Home doesn't carry hover-reveal action buttons (ack, defer, mark-disposition).

**Why this matters:**

Turning the queue into a working surface is a real feature, not a visual tweak. Every disposition action has to hit the immutable audit trail (per §7.7 of the design doc). "Defer" needs a data-model decision — is it a state on the indicator, a tag, a per-analyst pin? Optimistic updates need conflict resolution. Undo needs a window. These questions are worth answering, but they're a scoped piece of work, not a one-line visual change.

**What would flip this:**

A deliberate decision to scope and ship in-line triage actions, with the audit-trail / undo / defer-semantics questions answered ahead of time. Probably as its own commit titled `feat(home): in-line triage actions` with its own design note.

---

## 5 · Structured records are the default; specialized visualizations are opt-in

**Date:** 2026-05-14

**The call:** investigation starts with a **readable, structured record** of an entity — text, lists, panels, stated relationships. Specialized visualizations (graphs, treemaps, network diagrams, force layouts) are reachable from the record as a *lens* — "see this in graph view," "show me a timeline" — but are never the entry point.

**The principle underneath:**

A graph is powerful for the questions it's good at — "what's connected to what, and how" — and a bad interface for everything else. Most analytical questions are answered faster by reading a list of stated relationships than by interpreting their spatial layout. The product's job is to make sure nobody has to navigate a graph to get to information that a panel or a list would have communicated faster.

This is a sibling to **§2.6 data presentation, not summaries** and **§2.7 relevance over volume**: the calm, structured surface is the default; the impressive thing is opt-in.

**Concretely shipped:**

- `/intelligence/threat-groups` — list of canonical groups (text + counts, click-through). Used to render cards with embedded campaign + indicator lists; that's now collapsed to a scannable list with the deep read on the entity record.
- `/intelligence/threat-groups/[id]` — the readable record. Aliases stated as a list of badges. Campaigns listed with summary text. Indicators listed with score chips. Contributing sources listed with reliability. Related cases listed with status. No graph by default.
- **The graph view has no nav entry.** Removed from the Intelligence tab strip entirely. The `/intelligence/graph` route still exists but is reachable only from "See in graph view" buttons on entity records (threat-group records, cluster records, indicator detail panels with a threat-group attribution). The empty state (when you hit `/intelligence/graph` cold without `?focal=<id>`) routes you back to threat groups with the message "open a record first."
- Graph toolbar simplified: one default layout (the "attribution chain" — concentric rings around the focal) visible up front; alternates ("Grouped by activity," "Spread out") tucked behind a `Layout ▾` dropdown.
- Graph chips relabeled in plain language: `direct evidence`, `inferred`, `attribution`, `cases` — not `force-directed`, `cluster`, `node degree`.
- Canvas header inside the graph links the focal name back to its record and shows a "← Back to record" chip — every graph view is one click from its structured counterpart.

**What this rejects:**

- Vendor TIPs that present a graph view as the first thing an analyst sees when they open a campaign. The graph is impressive in demos and slow during real work.
- "Advanced mode" toggles. If the default has to hide complexity behind a toggle, the default surface is wrong; progressive disclosure should be the answer.
- Graph jargon (cluster, force-directed, node degree) in user-facing labels. Sophistication is allowed underneath; vocabulary should be readable by someone who's never heard the term.

**What would flip this:**

Specific, repeated user evidence that analysts open the record, immediately click into the graph, and stay there — never returning to the record. That would be evidence the record is failing to answer the analytical question. Without that evidence, every "make the graph more prominent" request gets answered with "improve the record's stated relationships first."

---

## 6 · Open gaps documented for the next pass

Documenting these here so they're not forgotten between sessions:

### a) Changelog of meaningful changes, not a counter

The "since you last looked" chip on Home shows a count (`2 new since 09:14`). The richer surface would be a small changelog of what *actually changed in a way you can act on*: `2 new critical indicators · 1 of your cases got a peer review · Recorded Future connector went unhealthy at 03:11`. A counter answers "how many," a changelog answers "what happened that matters."

Deferred until the platform actually generates per-user activity events. Right now there's no event log to project from — the seed data is static. Doing this without an event log would mean inventing fake activity, which is the kind of mock data that's misleading rather than useful.

### b) Source-reliability change deltas with magnitude

The Source signals chip shows count only (`N sources changed reliability this week`). The richer surface shows per-source magnitude: `GreyNoise +0.04 · Mandiant -0.02`. Deferred because the seed data doesn't track historical reliability changes — would need to introduce a `SourceReliabilityChange` event type and snapshot history.

### c) Score-vs-disposition feedback loop UI

§4.4 of the design doc talks about systematic disagreement between analyst dispositions and verdict scores as a calibration signal. There's no UI for surfacing "you marked this as a false positive but the model gave it 87" patterns yet. Lives in the calibration story.

---

## 7 · RBAC collapsed from five tiers to two — User and Admin

**Date:** 2026-05-14

**The call:** the design doc's §7 specifies five default roles (Viewer, Analyst, Senior Analyst, CTI Lead, Admin). We shipped two: **User** and **Admin**. The 5-tier vocabulary is gone from `lib/types.ts` and `lib/rbac.ts`.

**Why:**

The five tiers were a process distinction dressed up as a security boundary. In practice every user of the platform needs to submit indicators, work cases, mark dispositions, and review peer submissions — those are the daily operational actions. The only meaningful boundary is "who gets to configure the platform" (integrations, identity, user management, settings.write). That maps to one role: Admin. Everyone else is a User. Audit destination is **not** a tenant-admin concern — it belongs to the application owner (`/ops/audit-destination`).

Concrete check: the only checks that actually fired differently between Analyst, Senior Analyst, and CTI Lead were peer-review-promote and bulk-submit. Both should be open to every authenticated user — gating those is a process choice for the team to make through review, not a permission boundary.

**What stayed:**

- Position title (free-text "Senior Threat Intel Analyst", "Director, Security Ops") on `/profile/account` carries the "what's your job?" identity. Independent of the role.
- Admin still gets all configuration + security rights: `user.manage`, `settings.write`, `integration.configure`, `service_principal.manage`, `audit.read_all`.
- IdP group mapping: `SG-Platform-Admins → admin`, `SG-Platform-Developers → developer`, `SG-Platform-Users → user`.
- News Blog write access is **not** a Role. It is `User.canPublishBlog` (see §50). Do not add `Role = "blogger"`.

**What would flip this:**

Specific customer feedback that they need a distinct "read-only access for management who shouldn't submit" tier (Viewer comeback) — that's plausible. We'd add a third role rather than recreating the 5-tier vocabulary. The doc's distinction between Senior Analyst and Analyst doesn't have a security argument worth restoring; that's coaching territory, not RBAC.

---

## 8 · "My account" is the umbrella; profile and settings live inside it

**Date:** 2026-05-14

**The call:** there is one identity surface, called **My account**. The sidebar inside it carries Profile, Notifications, API keys (Personal section) plus Integrations and Platform groups for admins. The avatar dropdown has exactly one link into this area: **My account**.

**What this replaced:**

A two-link dropdown with "My account" → `/profile/account` and "Profile & settings" → `/profile`. Same destination, two names. The user had to guess which entry meant what.

**Why:**

Two entry points to the same area is duplication that costs cognitive load every time the dropdown opens. The mental model "My account is where I configure things about me" is enough — settings and profile are sections within it.

**Concretely shipped:**

- Avatar dropdown drops "Profile & settings." Identity header in the dropdown shows name + position title + role badge. One link beneath: **My account**.
- `/profile/*` shell renamed: page header is "My account" (h1) under "Account" eyebrow.
- Sidebar item "My account" renamed to "Profile" because the page header already says My account.

**What would flip this:**

The Personal / Integrations / Platform sidebar groups becoming so unrelated that it's worth pulling Integrations + Platform into a separate "Admin" destination at the top nav. We're nowhere near that — there are 11 items total in the sidebar and the admin items naturally cluster under collapse-able groups.

---

## 9 · Readability: floor at 11px font and /70 opacity for the 40–65 buyer

**Date:** 2026-05-14

**The call:** every sub-14px text instance bumped by 2px, and every `text-[#D6D8D8]/N` low-opacity usage raised to a /70 floor for body text (/65 for hints, /55 for purely decorative dividers). Cleared WCAG AA for normal text in the dominant secondary color.

**Why:**

The audit showed 559 of ~1,000 sized text instances at 11px or smaller, and 339 instances at /55 opacity (~3.2:1 contrast — below WCAG AA 4.5:1). The buyer for this product (enterprise CISO / CTI lead per §1.3 of the design doc) skews 45–60; presbyopia is universal by 50. Aesthetic-dense typography optimized for a younger design-eye crowd was producing strain for the actual audience.

**What changed mechanically (scripted, 46 files):**

- Fonts: 9→11, 10→12, 11→13, 12→14, 13→15. 14px+ left alone.
- Opacity (text-[#D6D8D8]/N only — backgrounds and borders untouched):
  - /25, /30, /35 → /55 (decorative divider dots only end up here)
  - /40, /45 → /65 (hints, captions)
  - /55, /65 → /70 (the new floor for actual body / secondary text)
- Two colored-text outliers hand-fixed: `text-red-300/50 → /75`, `text-amber-300/70 → /85`.

**What didn't change:**

Layout, color palette, information density, or the Maze-influenced aesthetic. No "accessibility mode" toggle was added — this is just the new default. Type still feels small-and-modern, just no longer punishing for a 55-year-old.

**What would flip this:**

Nothing reasonable. The bump is conservative — body text is still 14–15px, not 16–18px. If a future customer says the type is too small, we go up another 1–2px. The direction is settled.

---

## 10 · The graph view has no nav entry

**Date:** 2026-05-14

**The call:** the graph view is not a tab. It's reachable only from entity records ("See in graph view" on threat-group records, cluster records, indicator detail panels with a threat-group attribution). The `/intelligence/graph` route still works for deep links; the empty state (cold-load without `?focal=`) routes you back to threat groups with the message "open a record first."

**The principle this enforces:**

The structured, readable view is the default; the specialized visualization is opt-in. A graph is powerful for the questions it's good at — "what's connected to what and how" — and a bad interface for everything else. The product's job is to make sure nobody is forced through the graph to get information that a list or panel would have communicated faster.

**Concretely shipped:**

- Intelligence nav: 4 tabs (Threat groups, Infrastructure clusters, Sources, Intelligence requirements). Graph is gone.
- Threat-group record (`/intelligence/threat-groups/[id]`) — readable profile with aliases, campaigns, indicators, sources, related cases. "See in graph view" button in header and footer.
- Cluster record — same pattern; "See in graph view" available when the cluster has a threat-group attribution.
- Indicator detail panel — "See connections in graph view →" link under associations, conditional on having a threat-group attribution.
- Graph toolbar simplified: one default layout (the "attribution chain") visible; alternates behind a `Layout ▾` dropdown.
- Graph chips relabeled in plain language: `direct evidence`, `inferred`, `attribution`, `cases` — not `force-directed`, `cluster`, `node degree`.

**What would flip this:**

Specific evidence that analysts are losing time getting to the graph from records. Right now we have multiple entry points (every relevant record). If those don't work — if users keep saying "I want to start in the graph and explore" — that's a reason to add a graph tab back. We'd add it as a *secondary* destination clearly framed as the lens, not as a peer to the structured views.

---

## §11 — Indicators-first platform; team management lives in My account (2026-05-14)

**Decision:** the platform is positioned as an indicators-first read surface. The
primary lenses (Dashboards: Live / Patterns / Trends) show indicators, their
attributes, and the patterns they form. Team-management content — analyst quality,
workload, case-management — does not belong on the platform surface and lives
under My account → Team, admin-only.

**Why:** the product is "give analysts clean, enriched indicator data and let
them see what's malicious right now." It is not a workflow tool that assigns
tasks, scores analyst performance, or surfaces personal queues. Conflating those
two purposes was crowding the dashboard with content that wasn't the point.

**What changed:**

- Dashboard tabs renamed from audience labels (Analyst / CTI Lead / Executive)
  to information types: **Live activity** (now), **Patterns** (this week),
  **Trends** (30/90d + 14-day projection).
- Stripped from the dashboard surface: YourWorkCard, TeamQualityCard, the
  per-analyst quality table, the workload distribution panel, and the
  Cases-opened / Cases-resolved tiles.
- Trends gained a linear-regression forecast section (indicator volume + block
  rate, 30d history, 14-day projection, 95% prediction band). Forecasting
  is via visualization per §10.3 — no narrative summary.
- Submit moved to the avatar dropdown, gated by a new per-user
  `canSubmitIndicators` permission (admin role implies true). Free-for-all
  submission is over.
- Triage page deleted. The information-value triage offered is what the Live
  Activity dashboard already shows visually.
- Team management lifted into `/profile/team/{quality,workload,cases}`,
  admin-only sidebar group. The Workbench Cases tab stays for analysts who
  want it; cases are demoted on the indicator detail panel to a small "Referenced
  in cases" link list (no longer a RelationshipLine peer to threat-group attribution).

**What would flip this:** if analysts come back saying they need a personal
queue front-and-center, that's a sign the product is creeping back into
workflow-tool territory and we need to push it back to indicators-first. The
solution would not be to put YourWork back on the dashboard — it would be to
re-evaluate what we're missing about how analysts actually consume the
indicator surface.

---

## §12 — Connector framework (2026-05-15)

**Decision:** the connector framework lands as production-shape TypeScript
in `lib/connectors/` ahead of the production infra. Adapter contract,
GreyNoise adapter, registry, runner, and tests are real code. Inngest,
Prisma, KMS-encrypted secret storage, and the rest of the production
runtime are deliberately deferred.

**Why this order:** the shape of the adapter contract is the thing that
locks in everything downstream — how secrets are passed in, how
normalization works, how errors are categorised, how the scheduler invokes
adapters. Getting the shape right matters more than picking the runtime.
Once the shape is locked, the runtime is a swap, not a rewrite.

**What's real today:**

- `Adapter` interface with `pull()` + optional `push()`.
- `NormalizedClaim` shape that every adapter emits.
- `AdapterError` with categorised kinds (`auth` / `rate_limit` /
  `transient` / `permanent`) so the runtime can route retries correctly.
- `runAdapterPull()` — wraps an adapter call, catches errors, returns a
  structured outcome. Never throws.
- GreyNoise adapter with real REST conventions + fixture fallback when no
  API key is configured so the prototype demos end-to-end.
- Registry mapping `IntegrationKind` → adapter.
- 17 tests covering registry, descriptor, normalization, error
  categorisation, lastPullAt incremental, mass-scanner hints, fixture mode.

**What's deferred (production wiring):**

| Layer | Decision | Notes |
|---|---|---|
| Scheduler | Inngest | typed events + retries built in, works in Next.js |
| Persistence | Azure Database for PostgreSQL + Prisma | Managed Flexible Server in prod; Prisma for schema/migrations only. `tenantId` on every row + RLS. Local Docker Postgres for dev. |
| Secret storage | Azure Key Vault | Integration credentials and rotation; not localStorage or plain env in prod |
| Webhook receivers | Plain Next.js route handlers under `/api/integrations/[kind]/webhook` with HMAC signature verification | |
| Rate limiting | `p-throttle` per-adapter, declared via descriptor | |
| Idempotency key | `(tenantId, integrationId, externalId)` | already encoded in `NormalizedClaim.externalId` |

**Phasing from here:**

1. Add 2-3 more pull adapters (Mandiant, AlienVault OTX, MISP) — proves
   the framework against multiple vendor shapes.
2. Webhook receivers + signed-payload verification.
3. Outbound D&R push (Defender, Palo Alto, CrowdStrike).
4. Production runtime: Azure PostgreSQL + Prisma migrations, Key Vault
   secrets, Inngest wiring. Until this lands, adapter output flows through
   the existing in-memory store.
5. Reliability learning loop — disposition outcomes feed back into
   per-tenant source reliability.

**What would flip this:** if a customer needs us to support a vendor whose
auth or payload shape doesn't fit the current `Adapter` contract (e.g.
streaming/long-poll, multi-step OAuth, response schema that doesn't reduce
to `NormalizedClaim`), the contract evolves. Don't preserve it for
preservation's sake — it's the cheapest thing to change before runtime is
wired.

---

## §13 — On-demand vendor enrichment: resources, not conclusions (2026-06-16)

**Decision:** vendor enrichment queries configured threat-intel APIs and
surfaces **what each source returned** — separate claims, per-source
confidence, signal direction. The platform does **not** synthesize a vendor
verdict or auto-fill analytical narrative. Analysts weigh the inputs.

**Why:** customer API keys create value by attaching attributable vendor
context to indicators at submit time and on existing records. Collapsing
multi-vendor output into one score would violate inspectability and the
no-summaries commitment.

**What's real today:**

- `lib/enrichment/orchestrator.ts` — `enrichIndicator()` for one indicator;
  GreyNoise (IP), VirusTotal, Mandiant, Recorded Future, Abuse.ch (URL) when
  credentials exist. Skips sources without keys (no fixture fallback on live enrich paths).
- Submit flow — validate → enrich → gap detection → attach vendor evidence
  (`claimsToEvidence`, idempotent on `ev_ext_{externalId}`).
- Indicator detail — **Source resources** panel with **Refresh from sources**;
  `applyIndicatorEnrichment()` merges hints (tags, mass-scanner, attribution)
  and appends new evidence; emits `indicator.enriched` platform event.
- `lib/enrichment/vendor-contracts.ts` + `lib/connectors/fixtures/vendor-api-responses.ts`
  — canonical mock API shapes and contract tests for adapter → display →
  storage without live vendor HTTP in CI.
- `lib/enrichment/format.ts` — `EnrichmentClaimDisplay` / `StoredEnrichmentEvidence`
  formatters shared by submit and detail UIs.
- Per-vendor credentials under Profile → API keys (`lib/integration-credentials.ts`).

**What's partial:**

- Bulk submit does not run per-row enrichment (analysts refresh per indicator).
- Credentials live in `localStorage` (prototype only; Phase B KMS column).

**What would flip this:** if design partners need a single “enriched score”
from vendors, we'd expose it as an optional analyst-facing rollup with full
decomposition still available — never as a hidden input to the platform
verdict without explicit evidence rows per source.

---

## §14 — Soft client timeout for LLM brief synthesis (2026-07-06)

**Decision:** brief synthesis hooks use a **soft** client deadline
(`INDICATOR_BRIEF_GENERATION_TIMEOUT_MS`, 45s). When the deadline passes
while the server action is still running, show an interim **deterministic**
brief — but **keep awaiting** the server action and upgrade to the Azure
brief when it arrives. Never use `Promise.race` against the generation
promise.

**Why:** three parallel Azure LLM calls routinely finish just after the
45s client deadline (~47s observed locally). Racing the promises discarded
the Azure response and left lookup results without the LLM intel brief.

**Implementation:** `scheduleBriefSynthesisWithSoftTimeout` in
`components/indicators/indicator-brief-hook-helpers.ts`, shared by
`useIdeBrief` and `useIndicatorAgentBrief`. Regression tests in
`tests/indicator-brief-hook-helpers.test.ts` and `tests/use-ide-brief.test.tsx`.

**What would flip this:** if synthesis latency drops well below the interim
deadline, the interim deterministic flash could be removed. If latency grows,
raise the constant but keep the soft-timeout coordinator — do not revert to
hard `Promise.race`.

---

## §15 — Lookup and enterprise are separate accounts (2026-07-06)

**Decision:** Individual Lookup / IDE (`productKind: analyst_ide`) and
enterprise (`productKind: enterprise`) are **different products with
different tenants**. There is no in-place upgrade from a personal Lookup
account to an enterprise deployment.

**Why:** blast-radius, billing, and data ownership differ. Enterprise
customers need org-scoped provisioning (ops enrollment, SSO, team RBAC).
Merging a personal IDE tenant into an enterprise org would conflate
individual research history with regulated corporate intel and complicate
tenant isolation guarantees.

**What this means in product:**

- Lookup signup at `/signup` always creates `analyst_ide` tenants only.
- Enterprise customers are enrolled via `/ops` (or sales-led provisioning)
  as new `enterprise` tenants with a new admin user.
- Same person may hold both accounts (different emails recommended; global
  email uniqueness is enforced at login today).
- Lookup account page directs enterprise interest to sales — not an upgrade
  button.

**Individual tier changes (Lookup plans):** `free` ↔ `pro` ↔ `max` on the
same `analyst_ide` tenant via `/lookup/account` (`ideChangePlanAction`).
Upgrades and downgrades allowed. Billing not live — limits apply
immediately; payment integration hooks in later. Enterprise conversion is
still a separate account (above).

**What would flip this:** if design partners need a guided migration
(export Lookup history → import into new enterprise tenant), build that as
an explicit export/import workflow — not a `productKind` flip on the same
`tenantId`.

---

## 14 · Threat score calibration uses a transparent rubric + hybrid corpus, not ML

**Date:** 2026-07-07

**The call:** calibrate the existing three-layer rule model against a
~500-case hybrid corpus (synthetic templates + seed anchors + live-enriched
snapshot). Ground truth is a **senior-analyst rubric** (`lib/calibration/analyst-rubric.ts`)
— rule-derived expected buckets, not LLM labels or opaque ML training.

**Why:**

- Preserves inspectable decomposition (commitment §6 — data presentation, not AI verdicts).
- Lets us tune bounded coefficients in `lib/scoring-params.ts` with regression tests.
- Hybrid corpus covers vendor-template edges CI can run offline while still exercising
  real IOC shapes in `live-corpus.snapshot.json`.

**Shipped:**

- `lib/calibration/*` harness, `lib/calibration/rubric-research.ts` (7 documented signal tiers),
  `lib/calibration/research-anchors.ts` (28 tier-labeled cases),
  `tests/scoring-calibration.test.ts` (≥90% bucket accuracy on 500 cases, zero hard-constraint violations).
- `scripts/calibration-confirm.ts` — full confirmation gate.
- Tuned IP/VT/AbuseIPDB multipliers — see `docs/calibration-report.md`.
- `scripts/calibrate-scoring.ts` (offline optimizer) and `scripts/calibration-enrich-live.ts` (snapshot refresh).

**What would flip this:** disposition-volume feedback loops with enough labeled tenant outcomes to augment (not replace) the rubric — `lib/score-disposition-calibration.ts` remains diagnostic until then.

---

## 15 · Bounded LLM tasks route through a single gateway; investigation agent stays deterministic

**Date:** 2026-07-07

**The call:** all Azure OpenAI surfaces (brief synthesis, coach, search interpret, chart insight, case report draft) call `completeForTask` in `lib/ai/model-gateway.ts` with per-task profiles in `lib/ai/task-profiles.ts`. Indicator brief generation uses one server entry (`lib/ai/brief-service.ts`). The enterprise/IDE investigation agent rail remains **code-first** (`lib/agent/respond.ts`) — no open-ended LLM replies; the model picker was removed from the agent composer to avoid false affordance.

**Why:**

- One place for token limits, logging, fallback chains, and future per-task deployments.
- Brief was the highest-cost path (3 parallel LLM calls) with duplicated IDE/enterprise entry points.
- Architectural commitments §4 (code-first automation) and §6 (no AI summaries on agent rail) stay intact.

**Shipped:**

- `lib/ai/run-hybrid-task.ts` — deterministic-then-Azure pattern for chart insight (extend to coach/search client hooks next).
- `lib/ai/prompts/*` — centralized system prompts for brief, chart, report tasks.
- `lib/ai/observability.ts` — structured gateway completion logs.
- `lib/ai/sub-agents/*` — brief generation offloads to three parallel specialists (`brief.synthesis`, `brief.steps`, `brief.thinking`) via `runSubAgentsParallel`, each routed through the gateway with per-worker telemetry (`event: ai.sub_agent`).

**What would flip this:** wiring bounded `agent.ask` phrasing through the gateway while keeping actions in `execute-action.ts` — only if user research shows the deterministic replies are insufficient without adding narrative synthesis.

---

## 16 · Investigation agent chat has an explicit ability rubric and guardrails

**Date:** 2026-07-07

**The call:** the enterprise/IDE investigation agent (`lib/agent/respond.ts`) evaluates every message through `evaluateAgentChatGuardrails()` before routing. Abilities, hard limits, and research shortcuts live in `lib/agent/ability-rubric.ts`. Research-assist hints run only after grounded informational replies miss — they do not override indicator context answers.

**Why:**

- Analysts need clear expectations: the agent routes to platform data and actions, not autonomous verdicts, open-web research, or AI narrative briefs (commitments §1, §6).
- Tuned redirects (`is this malicious?`, `search the web`, `write me a brief`) reduce dead-end fallbacks and steer toward enrich, search, and report workflows.
- Empty-state starter prompts and `what can you help with?` share one contract so UI and replies stay aligned.

**Shipped:**

- `lib/agent/chat-guardrails.ts` — classify input: refuse / ability inquiry / allow; `formatResearchAssistHintReply()` for late-stage pivot hints.
- `lib/agent/ability-rubric.ts` — `AGENT_ABILITIES_CAN`, `AGENT_ABILITIES_CANNOT`, `AGENT_RESEARCH_ASSIST`, `AGENT_CHAT_STARTER_PROMPTS`.
- Agent empty state (`components/agent/agent-message-list.tsx`) shows starter prompts from the rubric.
- `lib/agent/context-suggestions.ts` + `AgentSuggestionChips` — clickable, context-aware suggestions (enrich, related actors/peers, cases, CVE links) that update as the analyst navigates; chips above the composer during active threads.
- **Lookup (`analyst_ide`)** uses a separate contract in `lib/agent/lookup-agent-rubric.ts` and `lib/agent/lookup-suggestions.ts`: suggestions and replies pivot across **researched lookup sessions and history**, not workbench inventory or time-windowed environmental queries. `AgentLookupResearchBridge` syncs `LookupProvider` state into the agent.

**What would flip this:** bounded LLM phrasing on the agent rail (see §15) would extend guardrails to include token-budget and citation rules — not remove the ability contract.

---

## 17 · Agent tool registry + orchestration; web search as a cited tool

**Date:** 2026-07-07

**The call:** the investigation agent plans work through `planAgentTools()` in `lib/agent/orchestrate.ts` against a typed tool catalog (`lib/agent/tools/*`). Replies expose `toolSteps` (what will run) and `proposedActions` (confirm/auto execution via `execute-action.ts`). **Web search** is a first-class tool (`web_search`) — server-side via Tavily when `TAVILY_API_KEY` is set, otherwise deterministic NVD/advisory links in dev. For **article / document** intents, `runWebSearch` also matches a **curated threat-intel RSS allowlist** (`lib/server/threat-intel-rss.ts`) and merges real feed item titles + permalinks ahead of portal/search-hub fallbacks. Results are **citations only**, appended after approval — not autonomous narrative and not evidence records. Kill switch: `THREAT_INTEL_RSS_ENABLED=0`.

**Why:**

- Analysts need transparency on *which* capability runs (enrich vs search vs navigate vs web).
- Code-first planning preserves commitment §4; tools extend the existing action model instead of LLM tool-calling.
- Open-web context is bounded: cited snippets with URLs, no verdict synthesis on the agent rail (§6).
- RSS fills the gap when Tavily is unset: article chips show document headlines from known feeds, not three identical IOC portal links.

**Shipped:**

- `lib/agent/tools/web-search.ts`, `lib/server/web-search.ts`, `lib/agent/web-search-actions.ts`
- `lib/server/threat-intel-rss.ts` — allowlisted RSS/Atom fetch + token match + short TTL cache
- Guardrails no longer blanket-refuse web phrasing — orchestrator plans `web_search` instead
- Thinking steps show "Selecting tools …"; message bubbles list planned tools

**Deferred:** scheduled ingest of RSS into `platform-feeds` / Evidence (same class as CISA KEV) — presentation layer only in this pass.

**What would flip this:** LLM-chosen tools (not code-planned) or narrative synthesis of web results on the agent rail — would need explicit decisions revisit.

---

## 18 · Lookup has no customer-facing API (deferred)

**Date:** 2026-07-10

**The call:** Lookup ships as a **web app only** — no public REST API, personal API tokens, SDK, or outbound webhooks for individual Lookup tenants. Internal session routes (e.g. `/api/lookup/brief`) serve the UI; they are not a programmatic product surface. Enterprise `/api/v1/*` remains a separate product.

**Why:** Launch scope is the analyst workflow in-browser. Scripting access adds docs, auth, rate limits, and support surface before the core product is proven.

**What would flip this:** Repeated customer demand for automation (bulk headless lookup, SIEM integration) with capacity to support API keys, versioning, and abuse controls — treated as a new product decision, not a launch default.

---

## 19 · Enterprise Lookup is personal research (no inventory)

**Date:** 2026-07-11

**The call:** Enterprise exposes a top-nav **Lookup** destination at `/research` (label “Lookup”). It reuses `LookupSession` + vendor enrichment for **personal research only**. There is no “Add to inventory,” submit, or any path that creates or updates tenant `Indicator` / inventory evidence from this surface. Freemium Lookup remains at `/lookup` (`analyst_ide`). Feed library and Skills on `/research` use `requireLookupResearchSession` (allows `enterprise` **or** `analyst_ide`) so tenant analysts get the same research tools without sharing history or accounts across productKinds.

**Why:** Analysts need ad-hoc enrichment without violating no-bare-indicators or polluting the inventory. Keeping research sessions per-user preserves tenant isolation while matching the Lookup research UX shape. Widening only the personal-research session gate (not freemium billing actions) keeps Feed library / Skills usable in both products.

**What would flip this:** An explicit product decision to promote research sessions into inventory via the full three-layer submit/validation path — never a silent auto-promote.

## 20 · Lookup Google OAuth: plan picker first, either-channel unlock

**Date:** 2026-07-12 · **Updated:** 2026-07-14

**The call:** Lookup offers **Google and Microsoft** sign-in and sign-up (Apple deferred). Signup always shows the **plan picker** (and terms) before social OAuth. New social accounts are provisioned as `analyst_ide` only — never enterprise. Social signup leaves the account **unverified until email or phone verification** — either channel unlocks (`isLookupAccountVerified` is OR). Verify-account always offers both channels. When SMS delivery fails (including Twilio undelivered / A2P errors), we automatically email a verification link; when email delivery fails and a phone is on file, we text an OTP. Existing Lookup users can sign in by email match. Enterprise tenants linked to that email are refused (`GoogleEnterpriseDenied` / `MicrosoftEnterpriseDenied`) and stay on Entra/password. Lookup Microsoft uses a **separate** app registration (`MICROSOFT_*`, tenant `common`) from enterprise Entra (`ENTRA_*`). Social OAuth uses a **same-tab redirect**.

**Why:** Freemium conversion needs social signup without bypassing plan selection. Phone remains valuable for recovery, but US A2P registration gaps (Twilio **30034**) left OAuth users stuck when SMS was the only unlock path. Channel backup keeps signup completing while ops finishes 10DLC brand/campaign registration. Keeping Entra exclusive for enterprise preserves SCIM/ops enrollment. Same-tab redirect is the reliable OAuth UX after popup shells repeatedly produced blank windows.

**Ops note (Twilio 30034):** US traffic from an unregistered 10DLC `From` number is accepted then marked undelivered. Register Brand + Campaign (A2P 10DLC), attach the long code to an approved Messaging Service, and set `TWILIO_MESSAGING_SERVICE_SID` (preferred) or keep `TWILIO_PHONE_NUMBER` once the number is campaign-linked.

**What would flip this:** Apple Sign In (same pattern), or requiring phone OTP specifically for social accounts again once A2P delivery is reliable.
---

## 20 · Audit destination is platform-owner only

**Date:** 2026-07-12

**The call:** Audit log mirroring configuration lives under `/ops/audit-destination`, not tenant My account. Tenant admins see the immutable audit log; they do not configure where events ship.

**Why:** Destination wiring (Log Analytics workspace, HEC endpoint, retention) is an application-owner / platform-ops concern. Exposing it in the tenant profile conflates tenant admin with platform owner.

**What would flip this:** A customer contract that requires self-serve destination configuration inside the tenant.

---

## 21 · Tenant Azure topology is platform-owner only

**Date:** 2026-07-12

**The call:** Subscription ID, region pinning, CMK paths, and compute/storage topology live under `/ops/tenant-infrastructure`. They are removed from tenant My account.

**Why:** Those details are application-owner / ops concerns. Tenant admins operate the product; they do not need the Azure blueprint.

**What would flip this:** A compliance requirement that tenant admins must attest to residency/CMK details inside the product UI.

---

## 22 · Developer role unlocks the REST API catalog

**Date:** 2026-07-12

**The call:** Add a third tenant role, **Developer**. Operational permissions match User. Only Developers see `/profile/developers` (REST endpoint catalog). IdP group `SG-Platform-Developers → developer`.

**Why:** Automation builders need a first-class surface for data APIs without giving every analyst that surface, and without collapsing API docs into Tenant admin.

**What would flip this:** Folding the catalog into Personal API tokens for all users, or requiring Tenant admins to see it as well.

---

## 23 · Lookup exposes a remote MCP server for third-party clients

**Date:** 2026-07-12

**The call:** Ship Streamable HTTP MCP at `/api/lookup/mcp`, authenticated with Lookup personal API tokens (`analyst_ide` only). Tools wrap the same Lookup ops as the web app — single + **bulk triage** (`parse_indicators` → `bulk_lookup_indicators` ranked by score → `export_lookup` / `export_bulk_lookup` as markdown/CSV/STIX). Documented at `/docs/mcp` (own docs tab, next to Skills and API v1). Account surface: Connections → API & MCP (`/lookup/account/connections?section=api`). MCP is the **canonical remote interface** for alert-shaped work without the web UI.

**Why:** Remote MCP clients need a first-class Lookup integration without pretending enterprise `/api/v1` inventory is Lookup. Session cookies cannot authenticate those clients. Access requires a verified Lookup account holder to explicitly authorize a personal API token; unauthenticated calls are rejected. Remote access still enforces the account’s plan tier and daily usage limits. Bulk + copy-as formats match the analyst’s daily shape (dozens of IOCs per alert → ranked explainable verdicts → paste into ticket/SIEM).

**What would flip this:** A separate OAuth device flow for MCP, or a published npm stdio package that proxies to this endpoint.

---

## 24 · Enterprise desktop shell = research browser + agent bridge

**Date:** 2026-07-12

**The call:** Ship an optional **Intellescope Desktop** (Electron) client for enterprise seats. The shell embeds the hosted enterprise UI plus an in-app **research browser** whose URL/title/selection/capped extract are shared with the investigation agent. The agent may **propose** research navigations (`browser_navigate`); default permission remains confirm. App icon is the Intellescope globe mark. Web remains source of truth for auth, tenant data, and connectors. Lookup is not packaged in this shell.

**Why:** Cross-origin research pages cannot be reliably read by a pure web agent. Desktop unlocks “eyes on what I’m reading” without autonomous verdicts or silent containment.

**What would flip this:** Tauri rewrite for smaller binaries, org URL allowlists as default-deny, or saving page snapshots as append-only evidence attachments.

---

## 25 · FreshRSS is self-hosted, opt-in for Lookup article citations

**Date:** 2026-07-13

**The call:** Integrate [FreshRSS](https://freshrss.org) as an optional owner-curated RSS source for Lookup agent article/RSS questions (`lib/server/freshrss.ts` → `web-search`). Soft-fails when unset. Local Docker on `:8081` via `npm run freshrss:setup`. Matches are exposed to Lookup only when `FRESHRSS_SHARE_WITH_LOOKUP=1`. Lookup users also get a **Feed library** research connector (`feed_library`) — connect under Account → Connections, then use the History ▾ control to search/include catalog feeds; the agent merges those feeds into article web search.

**Why:** Built-in public threat feeds are not a substitute for the operator’s curated subscriptions. FreshRSS is self-hosted (not a SaaS signup), so credentials stay in env and the feed set stays under our control. Sharing must be explicit because a single aggregator instance would otherwise leak matches across every Lookup tenant. Per-user Feed library selections are isolated via the user’s Lookup session row (sentinel MCP URL), not a shared env instance.

**What would flip this:** Per-tenant FreshRSS credentials, custom OPML upload, or a dedicated multi-tenant feed service with isolation.

---

## 26 · Lookup Skills are recommend-only playbooks

**Date:** 2026-07-14

**The call:** Lookup ships **Skills** — kebab-named playbooks (catalog or custom) that the Investigation assistant may load when a slash name or description match fires. Skills are managed under Account → Connections → Skills and History ▾ → Skills. Matching injects the skill body for that turn only. Skills never auto-enforce blocks, inventory mutations, or connector actions — recommend; the analyst decides. Documented at `/docs/skills` (own docs tab). Skills are separate from remote MCP (§23) and from Feed library / other research connectors.

**Why:** CTI work repeats structured procedures (phishing triage, infra pivots). Soft playbooks keep code-first automation without a drag-and-drop builder or silent enforcement that would violate the no-AI-summaries / analyst-decides posture.

**What would flip this:** Executable skill runtimes (scripts/VM), mandatory matching, or auto-apply to inventory/D&R without an explicit promote path.

---

## 27 · Docs Releases tab is the public changelog

**Date:** 2026-07-14

**The call:** Ship a **Releases** docs tab at `/docs/releases` backed by `lib/docs/releases.ts` (dated entries, newest first). Lookup product-update email CTAs default to this page (`See what's new`). Ops blasts may still override the CTA. This is presentation of shipped product changes — not an AI-written summary feed.

**Why:** Opt-in product-update email needed a durable, linkable surface so recipients can reread what shipped without digging through ops history. Keeping notes in-repo next to the docs chrome matches Skills / MCP / API v1.

**What would flip this:** A CMS or marketing site owning the changelog, or versioned GitHub Releases as the canonical source with docs only mirroring.

---

## 28 · Product News hub vs Docs Releases changelog

**Date:** 2026-07-14

**The call:** Ship a public **News** hub at `/news` (list + `/news/[slug]`) for longer-form features, capabilities, walkthroughs, and direction — code-authored in `lib/news/posts.ts`, same catalog pattern as Releases. **Releases** at `/docs/releases` remains the shipped-change log that product-update emails CTA to. News is not a substitute changelog and does not merge with Releases.

**Why:** Operators need a learnable “what can the product do / how do I use it” surface without diluting the opt-in email changelog. Keeping both code-authored avoids a CMS in this pass and stays inside Intellescope chrome (not a third-party newsroom clone).

**Follow-up (2026-12-05):** The **Blog** tab is the only News CMS. Operator-authored Feature / Capability / Walkthrough / Direction posts stay in `lib/news/posts.ts`. Blog posts live in platform-global `BlogPost` / `BlogAsset` (no tenant RLS) and mix into All, newest first. Do not merge blog posts into `/docs/releases`.

**What would flip this:** A marketing CMS owning both surfaces, or evidence that email recipients prefer story hubs over a dated changelog (then revisit email CTA defaults — not collapse the two UIs by default).

---

## 29 · Whole-app Light / Dark theme (light canvas `#FBFBF9`)

**Date:** 2026-07-15

**The call:** Ship a **whole-product** Light | Dark appearance toggle (marketing, docs, auth, Lookup, enterprise). Default remains **dark**. Light canvas is `#FBFBF9` with near-black ink (`~#1A1D24`). Preference is client-persisted (`localStorage` + cookie) with a FOUC boot script on `<html>`. No OS “system” option in v1. Hard-coded `#D6D8D8` / `white/` washes migrate to semantic `foreground` / `border` tokens so the flip is real, not just shell chrome.

**Why:** Buyer/readability preference for a light operational surface without abandoning the existing dark product default. Tokens + a mechanical palette migrate beat a per-page restyle.

**What would flip this:** Tenant white-label brand kits, or evidence that Light should be the default for new accounts.

---

## 30 · Evidence is append-only; indicators soft-delete; SourceHistory for as-of

**Date:** 2026-07-15

**The call:**

- **Evidence** stays append-only: ingest supersedes via new rows (`supersedes`), never in-place UPDATE of claim body. Withdrawal stamps `retractedAt`/`retractedBy` once. Postgres triggers block UPDATE/DELETE except (1) retraction-field UPDATE and (2) DELETE when `app.allow_evidence_purge=on` (tenant replace/offboard — the only sanctioned wipe).
- **Indicator → Evidence** FK is `onDelete: Restrict`. Indicators gain `deletedAt` soft-delete so inventory can hide without erasing the evidence trail needed to replay verdicts.
- **SourceHistory** snapshots full Source payload on seed and on every subsequent payload write; `sourcesAsOf(T)` + `selectScoringEvidence(..., asOf)` + `computeVerdictAsOf` enable point-in-time replay (params already pin on `Verdict.scoringParams`).

**Why:** Cascade-deleting evidence with an indicator defeats “replay any past verdict.” Mutating reliability inside `Source.payload` without history would make replays lie about what reliability was then.

**What would flip this:** A compliance requirement to hard-purge individual indicators *and* their evidence (legal hold / erasure) — then a documented purge path with explicit justification, not Cascade-by-default.

---

## 31 · Enterprise Stripe catalog is per-seat Pro/Max with soft overages

**Date:** 2026-07-14

> **Superseded by §42 (2026-07-26).** The per-seat pricing below (`$30/$100 per seat`)
> is historical. Platform is now flat volume pricing (**$60K / $120K per yr**) and seats
> no longer multiply price or included usage. The soft-overage mechanics and the
> `productKind=enterprise` Stripe wiring described here still hold; only the seat-based
> price envelope changed. See §42 for the current numbers.

**The call:** Enterprise billing stays **sales-led** (quotes / invoices / portal — no self-serve signup checkout). Catalog SKUs:

- **Enterprise Pro** and **Enterprise Max** licensed **per seat**. Enterprise Pro is `$30 per seat / mo` · `$150 per seat / yr` (below Lookup Pro list); Enterprise Max matches Lookup Max (`$100 per seat / mo` · `$1000 per seat / yr`).
- Soft included usage = `seats ×` that tier’s Lookup daily quotas (**tenant-wide** pool). Enterprise does **not** hard-cap when usage exceeds the allotment; excess units bill on Stripe Billing Meters (`lib/stripe/enterprise-meter.ts`) after `recordUsageEvent`.
- Overage list rates: shared usage `$0.20`, brief `$0.10`, report `$0.50`, manual refresh `$0.25` (per unit).
- Ops enroll captures tier, seats, interval, and optional `cus_…`; stored on `Tenant.features.enterpriseBilling` (+ `idePlan` / `stripeCustomerId`).
- On enroll (default when catalog configured), `ensureEnterpriseSubscription` creates/updates a Stripe subscription with **licensed seat quantity + four metered overage items** (`collection_method: send_invoice`). Webhooks with `metadata.productKind=enterprise` update billing without collapsing to freemium Lookup plans.
- Separate Stripe products/prices from freemium Lookup. Enterprise portal config is separate (`STRIPE_PORTAL_CONFIGURATION_ID_ENTERPRISE`).

**Why:** A single high per-seat ACV sticker mismatched how teams buy (seat count × familiar Pro/Max envelope). Soft caps keep platform work unblocked while still metering cost for burst usage.

**What would flip this:** Self-serve enterprise checkout, hard caps for compliance tenants, or negotiated custom ACV that bypasses the seat catalog entirely (still fine via Stripe Quotes with overrides).

---

## 32 · Post-ingest auto-enrichment with soft vendor budgets (2026-07-21)

**The call:** Newly created indicators from feed/connector ingest are **enqueued** into `PendingIndicatorEnrichment` and drained by the `pending-indicator-enrichment` cron (~every 15 minutes). The worker reuses `enrichIndicator` in **standard** plan mode and `applyIndicatorEnrichment` — same evidence path as manual “Refresh from sources.” Enrichment does **not** run inside the sync HTTP request.

**Skip gates (no vendor call):**
- Already enriched within `ENRICHMENT_AUTO_REFRESH_DAYS` (default **7**).
- Current verdict severity is **low** (`bucketFromScore` → `low`). Medium / high / critical still enrich.

**API spend control:**
- Per-cron batch size (`INGEST_ENRICH_BATCH_SIZE`, default 25).
- Soft per-vendor daily live-call threshold (`INGEST_ENRICH_VENDOR_DAILY_BUDGET`, default 200). Cache hits do not count. **Crossing the threshold does not pause enrichment** — it sends a one-shot ops alert (`PLATFORM_OPERATOR_EMAILS`) per vendor per UTC day, then continues.
- Kill switch: `INGEST_AUTO_ENRICH=0`.

**Discipline tests:** Evidence remains append-only / typed; no AI summaries; no bare indicators (feeds still carry claim context). The outbox table is FORCE'd under `tenant_isolation` (`20260804120000_pending_indicator_enrichment_rls`); claim walks the Tenant registry and scopes each `findMany` via `withTenantContext` so the drain stays correct under a NOBYPASSRLS role.

**What would flip this:** Hard budget caps, per-tenant budgets, priority queues (bypass-first), or enriching updated (not only created) indicators — each needs a separate plan.

---

## 33 · Control-bypass telemetry may auto-create provisional indicators (2026-07-21)

**The call:** When D&R ingest records a **bypassed** observation for an IOC the tenant does **not** yet track, the platform may auto-create a **provisional** indicator (`makeProvisionalIndicatorFromObservation`) so the control gap surfaces in inventory and scoring. This is an intentional, narrow exception to “no bare indicators” at the **UI/API submit** boundary — not a general submit-without-context path.

**Why it still satisfies the commitment:**

- The observation is itself analytical context: typed indicator, disposition outcome, encounter counts, timestamps, integration source, and (when present) a mapped `BypassCause`.
- Auto-created rows are **provisional**, tagged `auto-created` / `control-bypass`, with an explicit analyst-facing description — they require confirm/deprecate, not silent publish.
- Ids are a stable hash of `type:normalizedValue` so distinct values never collapse behind a truncated slug.
- Closed-loop still applies: mapped bypass causes materialize `Disposition` rows (`mapNativeBypassCause` + ingest), so the bypass chart is fed by connector telemetry, not seed data alone.

**What would flip this:** Requiring a human submit (or case) before any inventory row exists — even for tenant control bypasses — or treating auto-create as published rather than provisional.

---

## 34 · Unmapped native bypass codes stay uncategorized (2026-07-21)

**The call:** `mapNativeBypassCause` returns `undefined` when a vendor-native string is not in the integration's `bypassCauseMapping` and is not itself a platform taxonomy value. It does **not** invent `control_failure`.

**Why:** "The control failed" and "someone disabled the policy" drive opposite remediations. Folding open-ended SIEM `failure_reason` strings into one taxonomy bucket inflates that bucket with unknowns and makes the closed-loop bypass chart (commitment #3) less trustworthy. An honest gap beats confident noise (§2.7 relevance over volume).

**How it surfaces:** Bypassed dispositions without a mapped cause still materialize; `aggregateBypassPatterns` counts them as `uncategorized` (sorted last in the footer chips) so admins see which vendor codes still need mapping.

**What would flip this:** A per-vendor "default cause" config, or treating unmapped as `not_applicable` when the native field is absent vs present-but-unknown (two different gaps).

---

## 35 · Shared vendor cache is for speed, not suggestions (2026-07-21)

**The call:** `VendorEnrichmentCache` remains a **platform-wide** store of public vendor claims about public indicators (VirusTotal, GreyNoise, etc.). Silent cache hits across tenants are intentional — tenant A's lookup may make tenant B's faster without disclosing anything in the UI. Lookup **typeahead / suggestions must not** read this cache.

**Why the distinction:** Cache membership means “someone on this platform looked this up,” and a prefix query ordered by `fetchedAt` would turn that into an enumerable, recency-ordered investigation oracle. An adversary with a Lookup account could probe their own infrastructure and learn whether (and roughly when) it was under active research. Public IOC values do not make that exposure acceptable on a threat-intel product.

**What suggestions use instead:** The signed-in user's own Lookup session history (`searchLookupHistoryByPrefix`), scoped by `tenantId` + `userId`.

**Discipline tests:** Commitment #5 (strict per-tenant isolation) applies to *product-visible* cross-tenant signal. A shared *opaque* speed cache of non-tenant vendor payloads is an allowed exception; a shared *suggestion* surface is not.

**What would flip this:** Per-tenant vendor caches (higher vendor API cost), or an explicit ops-only admin search over the library with audit logging — never self-serve typeahead.

---

## 36 · Weak-signal cluster buckets are capped (2026-07-21)

**The call:** When discovering composite weak-signal associations (`discoverCompositeWeakSignals` / `candidateWeakPairsByBucket`), indicators are first bucketed by shared tag, MITRE technique, or campaign — then pairs are scored only inside those buckets. Each bucket is hard-capped at **`WEAK_SIGNAL_BUCKET_MEMBER_CAP = 64`** members (deterministic: lowest indicator ids kept). Pairs among members beyond the cap are not emitted from that bucket.

**Why:** Bucketing alone does not bound cost. Threat-intel tag distributions are heavily skewed — activity-class tags, `c2`, `phishing`, and similar labels can cover thousands of indicators. One uncapped bucket of size *k* still yields *k²/2* candidate pairs (≈4.5M at *k*=3,000), the same order as the original all-pairs scan and an OOM risk on a single panel open. The cap makes Σ bucket² bounded: worst case per bucket is C(64,2) = 2,016 pairs.

**Analytical tradeoff (intentional):** An indicator that shares *only* a common, oversized tag with hundreds of peers may no longer surface a weak-signal link it would have under uncapped all-pairs. That is accepted. Links still form through narrower buckets (specific MITRE techniques, campaigns, less-common tags) where the pair shares a more discriminative signal — the same substantive anchors `scoreWeakPair` already requires. Discovery that rested solely on co-membership in a corpus-wide tag was the weakest class of association and the one that sprayed false density.

**How to read "why didn't these two cluster?":** Check whether their only shared dimension was a high-cardinality-skewed tag beyond the 64-member keep set. If they also share a technique or campaign (or a rarer tag whose bucket stayed under the cap), they should still appear.

**What would flip this:** Raising the cap for tenants that accept higher latency/memory; replacing hard truncation with sampled or locality-sensitive pairing inside oversized buckets; or moving weak-signal discovery off the request path onto a bounded background job with its own budget.

---

## 37 · Class A corpora are hybrid, Postgres-backed, and absence-attributable (2026-07-21)

**The call:** Vendor and public-list sources split into two classes. Enrichment architecture, caching investment, and evidence attribution follow the class — not a one-size-fits-all “call the vendor” path.

### Taxonomy

**Class A — Corpus (tenant-agnostic, slow-changing, bulk-downloadable):** abuse.ch (ThreatFox, URLhaus, MalwareBazaar, Feodo), OpenPhish, KEV, EPSS, NVD, Tor exit lists, and Google Safe Browsing’s **local hash-prefix database**. These must not be the primary per-lookup network path. Ingest on a schedule into a shared index; answer membership locally; live HTTP is a **fallback on miss / stale / ingest failure**, not the happy path.

**Class B — Per-entity:** VirusTotal, Shodan, AbuseIPDB, crt.sh, RDAP, AlienVault OTX (and similar). These genuinely need a query per indicator. Caching, request coalescing, timeouts, and circuit-breaking earn their keep here. Safe Browsing’s **full-hash confirmation** after a local prefix match is Class B traffic even though the prefix DB is Class A.

### Hybrid is the template, not the compromise

NVD/EPSS already have the right shape: scheduled corpus for tracked entities, live fetch on miss. That pattern is the **general design for all of Class A**, not an exception.

Pure-corpus fails three ways: coverage gaps, ingest lag, and ingest failure. **Corpus-first with live fallback** degrades gracefully on all three — a broken ingest job costs latency, not silent correctness. The migration for ThreatFox (etc.) is therefore not “convert to corpus only”; it is “give ThreatFox the shape NVD already has.”

**Google Safe Browsing Update API** is hybrid *by protocol*: local hash-prefix filter + required full-hash confirm when a prefix matches. Design for both stages explicitly. Lookup API (`threatMatches:find` on every URL) is rejected — it pays latency on every check and discloses every customer-checked URL to Google, which sits poorly beside commitment #5 (isolation positioning). Cache and circuit-break the confirm step like Class B.

### Absence is evidence (and unlocks “clean” vs “Low”)

Today, an empty ThreatFox `search_ioc` cannot distinguish “not in ThreatFox” from “we didn’t successfully ask.” With a local corpus and a known snapshot time, **absence is a positive, attributable finding**: e.g. “not present in the ThreatFox corpus as of 03:00Z (snapshot covers N indicators).”

abuse.ch corpora are close to complete for what they cover, so absence there is analytically informative — not just a latency win. That is the raw material for separating **“no data”** from **benign / clean** in the UX: collapsing them was forced by epistemic poverty, not product taste. Corpus membership is how the platform earns the right to say “clean” instead of only “Low.”

### Evidence attribution (commitment #2)

Corpus **hits and misses** are **distinct evidence**, not folded into generic `reputation_assertion` / live-query claim shapes.

- `observed_at` (and the analytical “as of”) come from the **corpus snapshot timestamp**, not query time. “Present in ThreatFox snapshot 2026-07-21T03:00Z” is better provenance than “we asked at 14:23 and something came back.”
- Misses carry the same snapshot clock and an explicit membership-negative claim so scoring and UI can treat “not listed” as structured evidence.
- Live fallback results, when used, remain separately attributed (query-time evidence) so chain of custody does not pretend a live ask was a snapshot fact.

Claim-type vocabulary for membership hit/miss may be a closed extension (e.g. corpus membership / corpus absence) when implemented — do not overload `human_analyst_assertion`.

### Where the index lives

**Postgres indexed tables**, not per-instance memory as the source of truth. Process-local Maps have already failed twice (vendor staging cache; OpenPhish’s 1h module `feedCache`): multi-instance incoherence, serverless recycle death, uncapped RSS. Class A corpora are small enough (URLhaus / Feodo / Tor on the order of tens of thousands of rows) that indexed lookups are fast and coherent across instances. In-memory is allowed only as a **short-TTL read-through** over Postgres.

OpenPhish’s current per-process feed cache is classified as a **correctness bug**, not tidy debt — every instance downloads independently and the cache dies on recycle. Fix is `platform-feeds`-style scheduled ingest into Postgres (same hybrid template), not a longer module TTL.

### Lookup UX phasing

Class A answers are fast enough that **phase one is effectively synchronous** (local membership). Phase two may poll session status for Class B / live-fallback completion. **Do not build streaming infrastructure yet** — poll before stream.

### Sequencing notes (not a commitment to ship order)

Cheapest analytical win already on disk: **Tor exit list** — oracle/bulk download exists, but enrichment today only sees Tor as AbuseIPDB’s `isTor` side effect. Wire corpus membership so exit-node fact does not disappear when AbuseIPDB is slow, rate-limited, or not in the tool plan.

**Discipline tests:** No bare indicators; evidence remains typed, sourced, timestamped, append-only; no AI narratives claiming “clean” without corpus-backed absence (or equivalent attributable negative); shared corpus tables hold **public** list membership, not tenant investigation history (see §35).

**What would flip this:** Per-tenant Class A mirrors (cost / air-gap), pure-corpus with no live fallback for a specific feed whose publisher guarantees completeness + SLA, or streaming lookup UX once poll latency is proven insufficient.

## 38 · Lookup verdict is instant + explained + reproducible (2026-07-22)

**The call:** The Lookup “tab-complete” moment is not the score alone — it is an **explained, reproducible** verdict returned from the vendor library / session without waiting on Azure brief synthesis.

### Instant

Library-first enrichment (7-day Postgres vendor cache) remains the happy path; session reopen skips re-enrich. The **score chip / glance / reproducibility** chrome is instant from the session. The Assessment card holds thinking narration until brief synthesis finishes, then reveals the full brief **once** — it does not mount `LookupInstantAssessment` facts under thinking and swap later (that progressive flash was rejected). Soft-timeout interim deterministic reveals are ignored in `useIdeBrief` for the same reason; the scheduler still awaits Azure and paints on final result or error. Freshness is labeled from `libraryFetchedAt` / `fromVendorLibrary` — there is no Redis Lookup verdict cache.

### One-glance why

`formatVerdictGlanceWhy` surfaces the top **2** Layer-1 lifts and the strongest holdback as a single analyst sentence under the score chip (and on the MCP session DTO as `glanceWhy`). Factor math only — no LLM narrative.

### Reproducibility

`Verdict.scoringParams` + `modelVersion` are product chrome (`LookupReproducibility`); `LookupChangeStrip` is the “what changed” headline; Intelligence tab mounts full `VerdictDecomposition`.

### Trust killers fixed

- OTX pulse *names* are excluded from `claimSummary` and assessment bullets; structured markers (pulse count, malware, adversary, ATT&CK) remain for scoring corroboration.
- Weak-band VT on IPs still promotes to `ipStrongVtMultiplier` only with `attributeCorroboration` (the 45.148.10.143 case). Uncorroborated weak-band stays at multiplier 1 — a partial lift regresses calibration on stray detections.

**Discipline tests:** Data presentation not AI summaries for the glance line; evidence-first contributions; pinned params preserve audit replay.

## 39 · Every Lookup deposits an outcome-ledger snapshot (2026-07-22)

**The call:** Live Lookup / MCP / enterprise research **enrichment write** paths deposit the **analyst-facing** external-scope score into `VerdictLedgerEntry` (tenant RLS) via `scheduleLookupLedgerSnapshot`. Session get / recovery (read paths) do not deposit. Anonymized `ModelCalibrationSample` rows are still written only at oracle-join reveal — not at snapshot time. Existing snapshot→join→calibration-proposal jobs grade the ledger as before; they now also see real traffic when the flag is on.

**Why not `recordVerdictSnapshot` as-is:** That helper re-scores through `computeIndicatorVerdict` (inventory auto-scope). Lookup’s user-facing score is `buildLookupVerdict` (forced external). Re-scoring would calibrate a different model than analysts see. `buildLookupLedgeredVerdict` packages the already-returned verdict + oracle-stripped evidence snapshot.

**Gate:** `OUTCOME_LEDGER_LIVE` is **opt-in** (`1`/`true`/`on`). Default off for a volume-watch window. Fire-and-forget under `withTenantContext` — never blocks the Lookup response. Idempotent per `(tenantId, sessionId, UTC day)`.

**Payoff (Move 2):** `LookupCalibrationHint` reads anonymized samples and, once a bucket has enough labeled rows, shows “When we score Medium, oracle later agrees X%…”.

**Discipline tests:** Strict per-tenant isolation on the raw ledger; no tenant identifiers on calibration samples; no AI summaries.

## 40 · OTX enrichment timeout: longer budget, one retry, stale fallback (2026-07-22)

**The call:** AlienVault OTX `/indicators/…/general` is intermittently slow on pulse-heavy IOCs (7–15s+ hangs). Other vendors stay at the global 12s cap (`ENRICHMENT_SOURCE_TIMEOUT_MS`). OTX gets a 20s outer budget (`ENRICHMENT_SOURCE_TIMEOUT_MS_ALIENVAULT_OTX`), one in-adapter retry (~9s per attempt + 300ms gap), and stale library claims when both attempts fail — so Lookup still shows prior OTX evidence instead of a hard timeout empty.

**Not:** raising the global timeout for every vendor (would stall the whole parallel enrichment fan-out), or treating OTX hangs as missing API keys / Azure cache misses. Fresh cache reads soft-expire only (no delete-on-read) so stale fallback can still find the row after TTL.

**Discipline tests:** Per-tenant vendor cache for stale reads; no invented claims when the library has nothing.

---

## 38 · Universal UI vocabulary: glass toggles, soft tabs, muted kind meta (2026-07-23)

**The call:** One product control language, owned by `components/design-system/`:

| Role | Primitive | Use for |
|---|---|---|
| Toggle / segment | `LiquidGlassTrack` via `SegmentedControl` | Exclusive toggles only (day range, scope, create-mode, window) |
| Section / guide tabs | `SOFT_TAB_*` / `softTabItemClass` | Lookup detail, account nav, docs/news guides — **not** liquid glass |
| Document chrome | `SESSION_TAB_*` / `sessionTabItemClass` | Open Lookup sessions and multi-document strips (underline) |
| Open-ended view menu | Dropdown / current-view trigger | Side-rail view switchers that may grow (History / Feeds / Skills / …) |
| Kind / type meta | `KindMeta` / `KIND_META_CLASS` | `CVE`, `Malware`, indicator-type labels in lists |
| Severity | `ScoreChip` or `SeverityScoreMeta` | Score display only |
| Search / filter field | `SEARCH_FIELD_SHELL_*` (+ input / icon / kbd) | Soft rounded-xl shell — **not** liquid glass |
| Dense list row | `LIST_ROW_*` / `listRowClass` | History, feeds, collections, similar rails |
| Panel surface | `BRAND_PANEL_*` | Raised cards and account sections |
| Rail / canvas / well | `SURFACE_RAIL_*`, `SURFACE_CANVAS_*`, `SURFACE_WELL_*` | Side rails, app canvas, inset note wells |
| Dense work card | `SURFACE_CARD_*` / `surfaceCardClass` | Workbench, cases, intelligence, ops panels — replaces raw `bg-card` boxes |
| Modal shell | `SURFACE_MODAL_CLASS` | Dialogs / overlays over scrims |

**Hard rules**

- No pastel / sky / violet kind pills.
- No third tab language (no local magenta `rounded-md` section tabs outside `SOFT_TAB_*`).
- Liquid glass is for **toggles only** (`SegmentedControl`). It is **not** for navigation tabs, section tabs, search fields, or panel backgrounds.
- Equal-width glass pills are never used as tab strips. Open-ended side-rail views use a current-view dropdown.
- Severity color never appears on kind text.
- Search fields share one chrome recipe (default vs compact); do not invent per-panel input borders.
- List active state is soft fill + inset hairline ring — not a second colored chip system.
- Rails use `SURFACE_RAIL_*`; Lookup/account raised cards use `BRAND_PANEL_*`; dense enterprise panels use `SURFACE_CARD_*`. Do not invent a fourth `bg-card` border recipe.

**Why:** Docs, insights, Lookup detail tabs, workspace session tabs, and history kind chips had drifted into four visual systems. Analysts (and buyers 45–60) read inconsistency as unfinished product. Primitives first, then migrate surfaces — do not invent one-off chips per panel. Glass on tab strips also fails to scale past a few labels.

**What would flip this:** A deliberate second density language for enterprise workbench queues would need its own named primitive and an update here — not silent local CSS.

## 41 · Lookup is proof, travel, and conversion (2026-07-26)

**Scope:** Freemium Lookup (`analyst_ide`) only. Platform volume pricing is §42.

**The call:** Lookup’s job is proof, travel, and conversion — not revenue. Features that don’t serve one of those three stay off this surface (cases / dashboards / reporting belong to Platform).

### Travel
- Permalinks at `/lookup/shared/<token>` are **forever** (`expiresAt` null) until revoked. Viewing never meters. Creating a share still uses report quota.
- Share pages ship an **OG image** that renders the verdict (score / severity / headline) for Slack / Teams / Jira unfurls. Meta reads do not bump `viewCount`.

### Funnel
- One private **outcome-capture** field on the session (`analystOutcome`: malicious / benign / false_positive / inconclusive). Distinct from community remarks and from the internal calibration ledger.

### Pricing (Lookup)
| | Free | Analyst (`pro` id) |
|---|---|---|
| Price | $0 | **$49/mo** · **$499/yr** (15% off) |
| Lookups | **40/mo**, **10/day max** | **600/mo** |
| Overage | — | **$0.15** contract; opt-in, cap defaults to zero (hard-block until enabled; Stripe meter TBD) |
| Refresh | 0 | 20/day |
| Bulk / API+MCP / CSV+STIX | — | Yes |
| History | Last **10** | Full |
| Decomposition | Full | Full |

**Max is retired** from sale and signup; existing Max tenants stay grandfathered. Internal plan id for Analyst remains `pro` for Stripe/DB continuity.

**Meter rule:** originating a lookup burns quota; viewing a permalink does not.

**Platform isolation:** Platform volume pools and soft-cap rules are §42 — they do not inherit Lookup’s freemium monthly numbers.

**Deferred (explicitly skipped this pass):** competing hypotheses matrix, mounting `SourceAgreementBar`, honest abstention, engine/hypothesis-library version pinned onto the share token.

**Discipline tests:** No gating of verdict reasoning behind payment; meter volume and convenience only; no enterprise plan rename.

---

## 42 · Platform is volume + instances, not seats (2026-07-26)

**Scope:** Sales-led Platform (`productKind: enterprise`). Lookup freemium stays §41.

**Rename:** Customer-facing name is **Platform** / **Platform Scale**. Internal ids stay `pro` / `max` and `productKind: "enterprise"` for Stripe/DB continuity. Marketing copy says Platform; code paths may still say enterprise.

### Pricing (list ACV)

| | Platform (`pro`) | Platform Scale (`max`) |
|---|---|---|
| List | **$60K / yr** ($5K / mo display) | **$120K / yr** ($10K / mo display) |
| Users | **Unlimited** | **Unlimited** |
| Lookups | **25,000 / mo** pooled | **100,000 / mo** pooled |
| Shared overage | **$0.20** / lookup | **$0.15** / lookup |
| Connectors | **3** instances | **Unlimited** |
| Soft-cap | Never hard-block mid-incident; meter overage | Same |

Seats no longer multiply price or included lookups. Ops enrollment still stores `enterpriseSeats: 1` for schema continuity.

### Defensibility

- Audit lifecycle includes `verdict.viewed` / `exported` / `overridden` / `reviewer_attested`, with optional `modelVersion` on the audit row.
- Dual-control **reviewer sign-off** on indicators (producer ≠ attestor).
- Dossier export pins **engine version** and records analyst + reviewer attestation.

### Calibration

- Team › Calibration surfaces Brier / reliability bins from resolved dispositions (outcome ledger metrics), plus per-analyst quality.

### Cases = resolution capture

- Cases stay as the place to record what an indicator turned out to be (feeds calibration).
- Not positioned as ticketing, SOAR, or general case management. UI copy reflects resolution capture.

**Deferred:** Module packaging / design-partner $32K commercial terms (sales/ops).

**Discipline tests:** Soft-cap never hard-blocks Platform; unlimited users; volume pool is monthly for overage; no AI narrative summaries; evidence remains append-only.

### OEM hardening (2026-07-26 follow-up)

- Live `POST /api/v1/verdicts` and batches call `runLookupEnrichment` + `buildLookupVerdict` — **never** `buildSandboxOemVerdict` for non-sandbox auth.
- Sandbox (`pk_test_`) is the only synthetic path; partition is `sha256(token)` not client-chosen contiguous bytes.
- Live OEM stores (verdicts, batches, idempotency, unique meters) are Postgres + RLS; sandbox stays in-process.
- Observable keys and stable verdict ids share one canonical `type:value` (lowercased).
- Platform overage metering uses `monthlyUsagePeriodStart` against `enterpriseIncludedUnits` monthly pools.
- Meter create-then-count treats only Prisma **P2002** as duplicate; other DB errors surface (no silent under-count).
- Batch poll reaps `running` jobs stalled longer than 15m; workers heartbeat after each item. Not a real queue — escalate before high volume.
- Verdict outcomes append to `OemVerdictOutcome` (no payload RMW).

---

## 43 · OEM developer platform — unique observables, not calls (2026-07-26)

**Scope:** Sales/API reach layer for MSSPs and product embeds. Distinct from Lookup (§41) and Platform (§42).

**The call:** One MSSP contract should be worth fifty Team subscriptions. The product is the **versioned verdict object**, not a nice CRUD API. Meter **unique observables / month**; soft-cap forever; charge redistribution rights at OEM.

### Contract

| Surface | Rule |
|---|---|
| REST | `/api/v1/verdicts`, batches, usage, outcome; OpenAPI at `/api/v1/openapi` |
| Deprecation | Written policy at `/docs/api/deprecation` — no Tuesday breaks |
| Verdict object | score/confidence, hypotheses, evidence+retrieval, engine + hyp-lib versions, `computed_at`, `cache_age`, permalink; STIX 2.1 Opinion + Note |
| Batch | Async submit / poll / results |
| Webhooks | `verdict.computed` / `verdict.recomputed` actually dispatch |
| Usage | Response headers + `GET /api/v1/usage` |
| Idempotency | `Idempotency-Key` on writes |
| Sandbox | `pk_test_…` synthetic verdicts, no quota |

### Pricing (unique observables / mo)

| | Developer | Build | Volume | OEM |
|---|---|---|---|---|
| Price | $0 | $500/mo | $2,500/mo | $25–250K/yr |
| Uniques | 1,000 | 10,000 | 100,000 | Negotiated |
| Overage | — | $0.06 | $0.03 | Tiered |
| Attribution | ✓ | ✓ | — | — |
| Redistribution | ✗ | ✗ | ✗ | ✓ |

**Moat:** `POST /api/v1/verdicts/{id}/outcome` is free and unmetered.

**Reach:** TAXII 2.1 (evidence-backed), Lookup MCP, OpenCTI OSS connector (`connectors/opencti/`), Python SDK (`sdk/python/`).

**Cut:** GraphQL, websocket streaming, native connectors beyond the OpenCTI reference.

**Legal:** Terms prohibit redistribution below OEM; attribution required on Developer/Build embeds.

**Discipline tests:** Never hard-block OEM overage; outcome POST unmetered; unique meter ignores repeats; Platform/Lookup numbers stay isolated.

---

## 44 · Detonation evidence was silently dropped before scoring (2026-07-27)

**Bug (production):** Every hash lookup carrying a Hatching Triage detonation report was dropping that report — the highest-weight non-internal evidence available — before it ever reached the scorer. `vendorClaimsFromEnrichment` filters claims through `kindFromClaimExternalId(externalId)`, and the prefix map in `lib/enrichment/evidence.ts` had no `hatchingtriage` entry, so every `hatching_triage` claim resolved to `null` and was filtered out. The adapter was registered, unit-tested, and its source (`src_sandbox`) seeded — but its claims never survived to become evidence.

**Why fixtures missed it:** `scoring-detonation.test.ts` builds `Evidence` rows directly, bypassing the `externalId → kind → sourceId` wiring entirely. It was green before and after the fix.

**Fix:** Added `hatchingtriage: "hatching_triage"` to the prefix map (refactored the inline map into an exported `CLAIM_EXTERNAL_ID_PREFIX_TO_KIND`). Added the structural guard that would have caught it — the missing sibling of the existing `sourceIdForKind` guard — in `tests/enrichment-wiring-consistency.test.ts`: for every platform enrichment kind, a representative claim must survive `vendorClaimsFromEnrichment` and resolve to a seeded source.

**Impact:** With the fix, oracle-track measurement over 50 fresh MalwareBazaar hashes shows 94% strict-independent malicious recall with VirusTotal blind on all 50 — the first non-null strict-independent number in this line of work.

**Flagged, deliberately out of scope:** the `corpus:*` namespace (tor_exit + Class-A abuse.ch/feodo/urlhaus/threatfox/openphish/malwarebazaar) is likewise unmapped in this prefix map and routes through a separate path, so corpus-membership claims also never become scored evidence. Same bug class, but it's a scoring-methodology question (the oracle abuse.ch leakage-strip was partly vacuous for corpus-labeled cases), not a wiring typo. Excluded from the guard via a documented `CORPUS_NAMESPACE_KINDS` list pending a scoping decision. **→ Resolved in §45.**

---

## 45 · Every Class-A corpus claim was dropped before scoring — and it retires §44's 94% (2026-07-27)

**Bug (production, larger than §44):** Every Class-A corpus claim — abuse.ch (Feodo/URLhaus/ThreatFox/MalwareBazaar), OpenPhish, tor_exit — never reached scored evidence. Corpus claims carry a `corpus:<corpusId>:<hit|miss>:<type>:<value>` externalId; their integration kind lives in the **second** segment (`corpusId`), not the leading `corpus` prefix. `kindFromClaimExternalId` split on `:` and keyed off segment[0], so every corpus claim resolved to `null` and was filtered out by `vendorClaimsFromEnrichment` — the same filter as §44, one layer earlier in the namespace.

**Fix:** Added `CORPUS_ID_TO_KIND` (`lib/platform-corpus/types.ts`) mapping each corpusId to its kind (feodo/urlhaus/threatfox/malwarebazaar → `abuse_ch`; openphish → `openphish`; tor_exit → `tor_exit`), and special-cased the `corpus` prefix in `kindFromClaimExternalId` to resolve via segment[1]. Extended the wiring guard: dropped the `CORPUS_NAMESPACE_KINDS` exclusion §44 left pending, added a full-chain round-trip test asserting every corpus namespace id survives `vendorClaimsFromEnrichment` and attributes to a seeded source. Range coverage is now complete — no kind is excluded from the guard.

**Impact — where it's real:** product IP / domain / URL lookups. Deterministic probe: a Feodo C2 IP `0 → 82.9`, a MalwareBazaar hash `0 → 114`, tor_exit `0 → 0` (correctly neutral — membership, not malice). Before this, these had *zero* corpus evidence at the scorer. This is the true origin of the "Feodo C2 scoring 5 after the abuse.ch strip" defect recorded earlier as a thin-evidence composability problem: the evidence was never stripped, it never arrived.

**Correction — §44's 94% is retired, not confirmed.** §44 reported "94% strict-independent malicious recall with VirusTotal blind on all 50." That number was doubly hollow: (a) the oracle abuse.ch leakage-strip removed nothing because corpus abuse.ch was never in the evidence to strip — the independence machinery ran over a set that structurally excluded the source it guarded against; and (b) the sample happened to have VT blind on all 50, inflating the "independent" subset. With the strip now functioning and re-measured over a fresh MalwareBazaar sample, strict-independent malicious falls to ~2/50. But this is **not** the corpus fix reclaiming lost signal — for the hash oracle, corpus abuse.ch is label-identical to the MalwareBazaar oracle label and attributes to `src_abuse_ch` (an `ORACLE_SOURCE_ID`), so it is stripped *before* `classifyLaunderRisk` sees it and nets to zero in the independence math. The real driver of the swing is VirusTotal (`av_aggregator`, the confirmed-redistributor dimension) being present on the new sample where it was blind before. Honest floor: **the hash oracle's strict-independent malicious signal is near-zero once VT is present**; the earlier 94% was measurement error from a non-functioning strip, not signal that has since been lost.

**Order:** this had to land before the as-of backtest — the backtest reconstructs scores from historical feed listings and would have inherited the same drop, silently reproducing the vacuous strip on every historical case.

---

## 46 · Future-dated `observedAt` amplified evidence above fresh — a live clock-hygiene exposure (2026-07-27)

**Bug (production, not just a measurement artifact):** `recencyMultiplier` (`lib/scoring.ts`) computed `days = (now − observedAt) / DAY` with no lower bound and returned `Math.pow(0.5, days / halfLife)`. `observedAt` is the source's *own* first/last-seen timestamp, so a vendor stamping "last seen" ahead of our scoring instant — clock skew, or a feed that post-dates its last-seen — makes `days` negative and `Math.pow(0.5, negative) > 1`. The row was therefore not merely spared decay: it was **amplified above a fresh observation, uncapped**, scaling with how far into the future the timestamp sat. Because the multiplier rides on the signed contribution, the distortion followed the row's sign in *either* direction — a future-dated supporting row inflated the malicious score, a future-dated contradicting row deflated it. A single vendor stamping a last-seen a day ahead could push one row past everything else in the matrix. This is a live scoring dependency on third-party clock hygiene, not only a calibration-harness nuisance.

**Fix:** clamp the age at zero — `days = Math.max(0, …)` — so a future `observedAt` is treated as freshest (multiplier caps at exactly 1.0), never amplified. One line, in the safe direction (removes upward distortion only).

**Axis discipline:** this is the `observedAt` *recency* axis. The as-of *replay* boundary is a separate axis on `assertedAt` in `selectActiveEvidence` (drops assertions later than the scoring instant), and it is deliberately left untouched — the backtest depends on it. Clamping recency does not weaken replay.

**Precedent — and the more telling half:** `computeTemporalShape` (`lib/scoring-temporal.ts`) already clamped its age with `Math.max(0, …)`. So one temporal axis handled future dates correctly while the score-affecting one did not — the non-score-affecting display path was safe and the path that actually moves the verdict was the exposed one. The clamp mirrors the existing precedent rather than inventing a new rule.

**Verification:** regression test asserts a future-`observedAt` row yields `recencyMultiplier === 1` and an identical contribution to a now-observed row. Full calibration gate stays green (corpus-neutral — no corpus/seed row carries a future `observedAt`, so no score moved); the exposure was on live third-party data, which the corpus does not contain — itself a reason the harness never caught it.

---

## 47 · `TenantAsset` primary key is `(tenantId, id)`, not global `id` (2026-07-28)

**Bug:** Asset ids are `asset_<slug(externalId)>` with no tenant component (`stableAssetId` in `lib/connectors/apply-tenant-assets.ts`), but `TenantAsset.id` was a **global** primary key. Two tenants ingesting the same vendor `externalId` mapped to the same physical row. Under FORCE'd RLS on a shared Postgres, tenant B's `upsert` (`INSERT … ON CONFLICT (id) DO UPDATE`) could not see or update tenant A's row, so Postgres raised — failing B's connector sync because of A's data (cross-tenant availability interference). Deterministic on the ServiceNow fixture path: every tenant emits identical `snow_fixture_*` external ids, and `servicenow_cmdb` is in `SCHEDULED_CONNECTOR_KINDS`.

**Decision:** Composite primary key `@@id([tenantId, id])`. Keep `stableAssetId` as the per-tenant logical id (in-memory store and CMDB merge already treat id as tenant-local). Drop the redundant `@@unique([tenantId, id])` and the separate `tenantId` index (the composite PK prefixes `tenantId`). Upserts use Prisma's `tenantId_id` compound where. No row rewrite — existing rows keep their ids; the constraint change only allows the same logical id once per tenant.

**Why not embed tenant in the id string:** Would churn every store reference and break idempotent merge against already-persisted ids. The composite PK is the smaller, correct fix for shared co-tenancy; dedicated-DB-per-tenant deployments were already safe but are not the only target the RLS path serves.

**Surfaced by:** routine review PR #28 (`docs/reviews/2026-07-28-persistence-db.md`).

---

## 48 · Persistence hydrate is authoritative — preview must not survive into a DB session (2026-08-04)

**Bug (production review):** Platform Workbench showed 0 indicators while MCP returned 8 published IOCs for the same intended tenant; Intelligence showed 4 sample PIRs and a "Sample intelligence loaded" banner while MCP returned 0 PIRs. Calibration / dashboard probe numbers taken from that UI were preview data — same class of error as reconstructing a Lookup score from the wrong constant.

**Mechanism:** Two cooperating mistakes.

1. `IntelligencePreviewHydrator` auto-seeded client preview whenever threat groups + indicators were empty — including under persistence, before or beside the Postgres hydrate.
2. `hydratePersistenceCore` treated empty DB slices as "keep what the client already has" for IRs, sources, threat groups, campaigns, dispositions, etc., while always replacing `indicators` from the snapshot. Result: DB inventory (or empty inventory for a different tenant) wiped the operational list, but preview reference data stayed, with `intelligencePreviewActive` still true.

**Decision:**

- When `NEXT_PUBLIC_USE_PERSISTENCE ≠ 0`, never auto-seed intelligence / workbench preview. Empty tenants render empty; sample data is opt-in (`loadDemoDataset`) or local-only when persistence is off.
- `hydratePersistenceCore` takes the Postgres snapshot as authoritative for every core entity array, including empty arrays, and clears preview flags. Client-only caches (indicator reports, source documents) stay tenant-localStorage keyed.
- UI and MCP for a signed-in tenant must describe the same product. If they disagree, fix hydration / tenant binding before reviewing Platform surfaces.

**What this does not fix by itself:** logging into a different enterprise tenant than the MCP API key (e.g. Threatgrid internal vs `enterprise-dev`). That remains a session/tenant check — but after this change both surfaces will at least agree for whichever tenant the session actually is.

**Discipline test:** A persistence hydrate after preview seed must leave IRs/sources/threat groups empty when the snapshot says empty, and must not show the sample-intelligence banner.

**Follow-up (2026-08-04):** `/api/persistence/tenant` returning HTTP 200 `{ enabled: false, payload: null }` is indistinguishable from an empty tenant at every layer above it. Disabled persistence now returns **503** with a `reason`, the Workbench empty state distinguishes "Inventory unavailable" from "Inventory is empty", `/api/health` exposes `checks.persistence`, and deploys set `USE_PERSISTENCE=1` explicitly.

---

## 49 · In-app MFA is required for every Lookup account (2026-11-26)

**The call:** Lookup (password and Google/Microsoft) must complete a second factor on every sign-in, including accounts that already existed. No grandfathering. Enterprise/Entra stays on IdP Conditional Access — no second app prompt.

**Channel:** After password/social, we email a 6-digit code to the address the account signed up with. Sign-in MFA does **not** use SMS (Twilio A2P 30034 left US texts undelivered). Phone remains available for signup/recovery verification, not as a sign-in factor. No authenticator app is required.

**Discipline test:** Password `authorize()` must not mint a JWT. Existing Lookup JWTs without `mfaSatisfied` must redirect to `/login/mfa`. Tests use fixture mailboxes only — never production users.

**Gate:** `IN_APP_MFA_ENABLED=1` turns Lookup sign-in MFA on (email-only). Unset or `0` restores pre-MFA sign-in. Production ships the email path; SMS is not a sign-in factor.

---

## 50 · News blogger is a User flag, not a Role (2026-12-05)

**The call:** Public News Blog write access is `User.canPublishBlog` (default false). Do **not** add `Role = "blogger"`. Tenant Admin does **not** get write. Grant path is `scripts/set-user-blogger.ts <email> on|off` — no user-management UI in this pass.

**Why:** `Role` is exclusive (`user` | `admin` | `developer`) and drives tenant RBAC. A fourth role would replace the person's operational role. Blogging is an orthogonal application-builder grant for Intellescope marketing content.

**Content model:** `BlogPost` / `BlogAsset` are platform-global (no `tenant_isolation` RLS). Public `/news` has no tenant context. Slug uniqueness is checked against both `BlogPost` and code-authored `NEWS_POSTS`. Composer **Auto format** is a structural pass (paragraphs, section headings, uploaded images as article figures). It never inserts images from other News posts. The Write body is a visual editor: Bold/Italic change the selected words on the page. Markdown remains the stored source and the public renderer still sanitizes it. **Review before publish:** Write/Edit save a draft and open `/news/blog/[slug]/review`. `publishedAt` is set only from that page’s Publish control.

**Discipline test:** `canPublishBlog({ canPublishBlog: false })` is false even when the account is tenant `admin`. Flag on is the only write gate. Blog markdown must escape HTML and drop `javascript:` URLs. Migration must not enable RLS on `BlogPost` / `BlogAsset`.

**Share (2026-12-05):** Anyone can share News, Blog, and Docs — no login, no blogger flag. Social intent links (X, LinkedIn, Facebook) plus copy/native share. Open Graph / Twitter cards are generated at `/api/share/og` with a small Intellescope mark in the card chrome (no giant overlay). Reading surfaces (News, Docs) carry a small INTELLESCOPE mark at the bottom of the card — not a full-bleed overlay.

---

## 51 · Signed-in users keep the public site (2026-12-05)

**The call:** A Lookup session is allowed to roam `/`, `/news`, `/docs`, `/pricing`, `/contact`, and the other public marketing paths. Post-login must honor those callbacks instead of forcing `/lookup`. Lookup chrome links the brand mark to `/` and exposes News / Documentation / Pricing; landing nav shows **Lookup** (not Sign In) when authenticated.

**Why:** Sign-in used to swallow every non-Lookup callback, and the Lookup shell had no way back to the marketing site. That trapped people inside Lookup after they logged in to write a blog post or just to look around.

**Discipline test:** `resolvePostLoginPath("/news/blog/new", "analyst_ide")` is `/news/blog/new`. `resolvePostLoginPath("/home", "analyst_ide")` is still `/lookup`. Enterprise UI prefixes stay closed unless the enterprise flag or demo persona allows them.

---

## 52 · Lookup bulk is MCP + HTTP, not saved (2026-12-26)

**The call:** The 100-indicator bulk path (web Upload list) is the same ops on remote MCP (`bulk_lookup_indicators`) and `POST /api/lookup/bulk`. Same Analyst token, same quota, same `persist: false`. Enterprise `/api/v1` inventory and OEM batches stay a separate product.

**Why:** Decision 18 deferred a Lookup REST catalog. Decision 23 made MCP the canonical remote interface. Scripts that are not MCP clients still need the list path without storing those indicators. A single bulk route on the existing personal token is the smallest HTTP surface that matches the web contract.

**Discipline test:** Bulk MCP/HTTP responses include `persisted: false`. `get_lookup_session` / `export_bulk_lookup` refuse ephemeral session ids. Input accepts `values[]`, alert paste, or CSV/list. Cap remains `BULK_LOOKUP_MAX_SIZE` (100).
