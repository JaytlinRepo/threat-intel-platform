# Project Roadmap — Threat Intelligence Platform

## Context

This is a CTI analyst workbench prototype: a single workspace for ingesting indicators, scoring them with full inspectability, triaging at the queue level, running cases through to disposition, and managing the underlying intelligence records (threat groups, clusters, sources, requirements). The prototype is feature-rich on the surface — analyst home, three dashboard lenses, three-layer search and scoring, six-state case management, full intelligence record CRUD, identity/integration/audit settings, and a connector framework with one working end-to-end sync slice — but runs entirely on a seeded in-memory store with a mock LLM and mock auth.

The product has **pivoted since the original scaffold** (see `docs/decisions.md` §11): it is now **indicators-first**. Dashboards show Live / Patterns / Trends (not per-role landing pages). Team management lives under Profile → Team. Triage queues were deleted in favor of the Live activity dashboard.

**Last updated:** 2026-07-14 (Lookup self-serve + Stripe + MCP live · enterprise Lookup at `/research`)

## Where we are

| ✅ Shipped | 🟡 Partial | ❌ Not started |
|---|---|---|
| Analyst home (24h view, sparklines, calibration card) | Audit logging (UI + destination config, no immutable backend) | Real Entra ID SSO + SCIM provisioning |
| Three dashboard lenses: **Live / Patterns / Trends** (indicators-first) | Closed-loop disposition (model + UI; no real D&R feedback) | Per-tenant Postgres + Prisma persistence (🟡 schema landed) |
| Event log foundation (`lib/events.ts`) + Activity page + per-indicator timeline | Coach panel (deterministic mock, not Bedrock) | Read-only REST / GraphQL API |
| Three-layer scoring with full inspectability + **409** unit tests | Integrations: 9 adapters wired (GreyNoise, Mandiant, OTX, MISP, VT, RF, Abuse.ch pull + Defender, CrowdStrike push); 10 catalog kinds UI-only | |
| Search (NL + facets + structured) + CSV/Excel export | Connector ingest works in-memory (`ingestNormalizedClaims`); no Inngest / KMS secrets | |
| Six-state case management, 5 templates, @mentions, timeline | RBAC collapsed to User / Admin (deliberate; see decisions §7) | Per-tenant Azure infra + customer-managed keys |
| **On-submit vendor enrichment** — GreyNoise, VirusTotal, Mandiant, Recorded Future, Abuse.ch (URL) when keys configured; surfaces source resources (not platform conclusions) | Bulk submit skips per-row enrichment (documented; refresh per indicator) | Anomaly detection on event log |
| **Indicator detail re-enrich** — “Refresh from sources” merges vendor hints + idempotent evidence; emits `indicator.enriched` | Integration credentials in localStorage (prototype only) | |
| Per-vendor API keys page (dropdown credential fields, masked secrets) | | |
| **Vendor API response contracts** — canonical mock payloads, display/storage formatters, full pipeline tests | | |
| **Live dashboard consortium** — multi-partner signal stat + row badges + relevance boost | | |
| Indicator detail: enrichment-first panel, MITRE tags, cluster + IR alignment | | |
| Intelligence records: threat groups, clusters, sources, IRs (navigable detail pages) | | |
| Graph view (reachable from records, no nav entry — by design) | Source-reliability deltas (event kind exists; dashboard UI removed per decisions) | |
| IR match rules: data-driven engine + admin editor | Watchlists feed GreyNoise / VirusTotal pulls on sync | |
| Connector framework + end-to-end pull sync (paste key → Run → indicators land) | | |
| Consortium hub + partner workspace observations (Splunk ES pull) | | |
| Bulk submission (paste/CSV import, shared context, per-row validation) | | |
| Saved searches + watchlists | | |
| First-run teaching states (Live, Search, Indicators) | | |
| Marketing landing + mock login flow | | |
| Maze-aligned dark theme + design-system primitives | | |

## Discipline tests (the guardrails)

Every roadmap item is filtered through the six architectural commitments in `CLAUDE.md`:

1. **No bare indicators** — every score has a decomposable verdict.
2. **Evidence is first-class** — typed, immutable, append-only.
3. **Closed-loop disposition** — bidirectional D&R story (modeled; not fully wired).
4. **Per-tenant isolation** — no cross-tenant data plane (told via UI; no real infra yet).
5. **No AI summaries** — readable records, not AI-flattened abstractions.
6. **Relevance over volume** — surface what matters; mass scanners de-emphasized.

If a proposed feature can't clear these, it doesn't ship.

## Recommended sequencing

### Phase A — Tighten the prototype *(complete)*

**Outcome:** the prototype tells a fuller, more coherent product story without depending on backend work.

| Item | Status |
|---|---|
| Event log foundation | ✅ Shipped |
| Three dashboard lenses (Live / Patterns / Trends) | ✅ Shipped (reframed from original "three audiences" plan) |
| MITRE tagging + IR match rules + activity timeline | ✅ Shipped |
| Connector framework + first working sync slice | ✅ Shipped (`da42fac`) |
| VirusTotal + Recorded Future pull adapters | ✅ Shipped |
| CrowdStrike push + Abuse.ch pull adapters | ✅ Shipped |
| Bulk submission flow | ✅ Shipped |
| Saved searches + watchlists | ✅ Shipped |
| First-run teaching states + indicator detail density pass | ✅ Shipped |
| React component tests | ✅ Shipped |
| Watchlist → connector wiring (GreyNoise / VirusTotal) | ✅ Shipped |
| Fix build health (ESLint, flaky time-dependent tests) | ✅ Shipped |
| On-submit vendor enrichment (GreyNoise + VirusTotal) | ✅ Shipped (`942ba45`) |
| Vendor API response contracts + pipeline tests (no live HTTP in CI) | ✅ Shipped (`942ba45`) |
| Per-vendor API keys UI (masked credentials, integration dropdown) | ✅ Shipped (`15bc42c`) |
| Indicator detail “Refresh from sources” + `indicator.enriched` event | ✅ Shipped |
| Extended enrichment orchestrator (Mandiant, RF, Abuse.ch) | ✅ Shipped |
| Bulk submit enrichment policy (refresh per indicator after import) | ✅ Shipped |
| Consortium multi-partner signal on Live dashboard | ✅ Shipped |

### Phase B — Production-readiness path *(in progress)*

**Outcome:** the prototype becomes a sellable v1.0 — real auth, real persistence, real (selective) integrations, real API surface.

**Tracking doc:** `docs/phase-b.md`

| # | Workstream | Status |
|---|------------|--------|
| 1 | Per-tenant Azure PostgreSQL + Prisma schema | 🟡 Schema + client; prod target in `docs/phase-b.md` |
| 2 | Repository layer + Zustand cutover | 🟡 Core indicator mutations + hydration |
| 3 | Entra ID SSO + SCIM provisioning | ❌ |
| 4 | Azure Key Vault for integration secrets | ❌ |
| 5 | Production connector runtime (Inngest, webhooks) | ❌ |
| 6 | Read-only REST + GraphQL API | ❌ |
| 7 | Two bidirectional integrations with real calls | ❌ |
| 8 | Audit log backend + immutability enforcement | ❌ |

*Phase A complete as of 2026-06-16. Phase B started with persistence schema.*

### Phase C — Differentiated v1.5+

1. **Real Bedrock LLM-as-coach (M)** — swap deterministic mock; coach contract exists.
2. **Expanded enrichment connectors (M)** — GreyNoise + VirusTotal on submit/detail shipped; wire Mandiant, Recorded Future, Abuse.ch into `enrichIndicator()` next; remaining catalog kinds per design-partner demand.
3. **MISP bidirectional sync (M)**.
4. **Anomaly detection on the event log (L)** — requires Phase B persistence.
5. **Deeper case patterns (M)** — comment threads on evidence, saved graph views.

## What we deliberately won't build

- **Five-tier RBAC** — collapsed to User/Admin (decision §7).
- **AI-generated summaries of records** — violates no-summaries commitment.
- **Cross-tenant comparisons or benchmarks** — violates isolation.
- **Visual playbook / automation builder** — out of scope through v1.5.
- **Self-service signup / freemium tier** — ~~sales-led only~~ **shipped** as Lookup (`analyst_ide`) with Google/Microsoft OAuth, Stripe Pro/Max, and remote MCP. Enterprise remains sales-led enroll.
- **Role-specific landing pages** — decision §1; personal state on Home is fine.
- **Workflow-tool dashboards** — team quality / workload moved to Profile → Team (decision §11).
- **Lookup ↔ enterprise account handoff / history import** — deferred by design (decision §15); prevents personal research leakage into tenant inventory.
- **Apple Sign In / email IOCs in Lookup** — deferred (coverage + OAuth later).

## How to use this document

- Revisit quarterly; rewrite when a phase completes, not when individual items ship.
- Track per-decision rationale in `docs/decisions.md`, not here.
- Agent context lives in `CLAUDE.md`; authoritative product spec in `docs/design.docx`.
- Project board: <https://github.com/users/JaytlinRepo/projects/2>
