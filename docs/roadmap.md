# Project Roadmap — Threat Intelligence Platform

## Context

This is a CTI analyst workbench prototype: a single workspace for ingesting indicators, scoring them with full inspectability, triaging at the queue level, running cases through to disposition, and managing the underlying intelligence records (threat groups, clusters, sources, requirements). The prototype is feature-rich on the surface — analyst dashboard, three-layer search and scoring, six-state case management, full intelligence record CRUD, identity/integration/audit settings — but runs entirely on a seeded in-memory store with a mock LLM and mock auth. This roadmap exists because the prototype is now at the point where the next decision matters: do we keep widening the surface, or start hardening what we have toward a sellable v1.0?

## Where we are

| ✅ Shipped | 🟡 Partial | ❌ Not started |
|---|---|---|
| Analyst home (24h view, sparklines, calibration card) | Audit logging (UI + destination config, no backend) | 7d CTI-lead + 30/90d executive dashboard views |
| Three-layer scoring with inspectability and confidence | Closed-loop disposition (model present, no real downstream) | Read-only API + workflow-actions endpoint |
| Search across NL + facets + structured, CSV/Excel export | Smart search (saved searches and watchlists deferred) | Bulk submission flow |
| Six triage queues incl. bypass and active threat | RBAC (collapsed from 5 tiers to 2 deliberately) | Real Entra ID SSO + SCIM provisioning |
| Six-state case management, 5 templates, @mentions, timeline | Coach panel (deterministic mock, not real Bedrock) | Per-tenant Azure infra + customer-managed keys |
| Indicator detail with three-layer verdict decomposition | First-run / teaching empty states (none yet) | Bidirectional integrations (catalog only; no real calls) |
| Intelligence records: threat groups, clusters, sources, IRs | | Per-user activity changelog ("since you last looked") |
| Graph view (reachable from records, no nav entry — by design) | | Source-reliability change deltas |
| Identity, integrations, service principals, webhooks, tenant settings | | React component tests (suite is node-only) |
| 124 passing unit tests across all lib modules | | |

## Discipline tests (the guardrails)

Every roadmap item is filtered through §22's four disciplines:

1. **Preserve no-bare-indicators** — every score has a decomposable verdict.
2. **Per-tenant isolation** — no cross-tenant data leakage, ever.
3. **No summaries** — readable records, not AI-flattened abstractions.
4. **Relevance over volume** — surface what matters, not everything that exists.

If a proposed feature can't clear all four, it doesn't ship.

## Recommended sequencing

### Phase A — Tighten the prototype

**Outcome:** the prototype tells a fuller, more coherent product story without depending on backend work. Foundation work that quietly unlocks Phases B and C.

1. **Event log foundation (M)** — a single in-memory append-only event stream. Unlocks three deferred items at once: per-user changelog, source-reliability deltas, and the score-vs-disposition calibration loop. This is the single highest-leverage piece in the entire roadmap.
2. **Three dashboards completed (M)** — add the 7d CTI-lead and 30/90d executive views. The analyst lens is solo right now; the design doc demands all three audiences.
3. **Saved searches + watchlists (S)** — the search bar is bidirectional but ephemeral. This makes it a workflow.
4. **Bulk submission flow (S)** — paste-many / CSV-upload variant of the existing single-submit path. Re-uses validation.ts.
5. **React component tests + first-run teaching states (S)** — the node-only suite leaves UI uncovered; teaching states make the prototype demo-able to non-analysts.

*Why first:* every item is achievable inside the existing Zustand prototype, doesn't require a backend, and three of them depend on or feed the event log. Build the foundation, then the deferred items become weekend tickets.

### Phase B — Production-readiness path

**Outcome:** the prototype becomes a sellable v1.0 — real auth, real persistence, real (selective) integrations, real API surface. This is the longest phase by time.

1. **Per-tenant backend + persistence (L)** — replace seeded Zustand with a real datastore. Non-negotiable for §22's per-tenant isolation discipline.
2. **Entra ID SSO + SCIM provisioning (L)** — replace mock auth + persona switcher. The 5-tier RBAC stays collapsed (decision §7); SCIM still maps groups → the two collapsed roles.
3. **Read-only REST + GraphQL API + workflow-actions endpoint (M)** — §11. Read-only first; write paths remain deferred.
4. **Two bidirectional integrations (M each)** — pick from the 19-kind catalog based on design-partner demand. Real calls, real bypass-cause feedback, real disposition close-loop on the picked two.
5. **Audit log backend + immutability enforcement (M)** — promote the UI-only audit log into a real append-only store with the chain-of-custody guarantees the evidence schema already declares.

*Why second:* nothing here is achievable without infra commitment. Phase A is months; Phase B is quarters. Don't start it before the prototype has earned its design-partner conversations.

### Phase C — Differentiated v1.5+

**Outcome:** features that put the platform ahead of competitors named in §19.5 — not table stakes, but the reason a buyer picks this over an incumbent.

1. **Real Bedrock LLM-as-coach (M)** — swap the deterministic mock for live calls. Coach contract already exists; this is wiring, prompt design, and guardrails.
2. **Expanded enrichment connectors (M)** — most of the 19-kind catalog brought online, prioritized by design-partner usage data from Phase B.
3. **MISP bidirectional sync (M)** — community signal credibility.
4. **Anomaly detection on the event log (L)** — cluster-of-clusters detection, requires Phase A's event log + Phase B's persistence.
5. **Deeper case patterns (M)** — saved graph views, comment threads on individual evidence items, observer roles on cases.

*Why last:* every item here either depends on Phase B persistence, Phase A's event log, or design-partner usage signal we won't have until Phase B ships.

## What we deliberately won't build

Saying no quickly preserves design coherence. The following are out by decision, not by oversight:

- **Five-tier RBAC.** Collapsed to User/Admin (decision §7). SCIM still ships in Phase B against the two roles.
- **AI-generated summaries of records.** Violates §22 no-summaries. Coach explains; it does not flatten.
- **Cross-tenant comparisons or benchmarks.** Violates §22 isolation.
- **Visual playbook / automation builder.** Out of scope through v1.5.
- **Self-service signup / freemium tier.** Sales-led motion only; reinforces per-tenant guarantees.
- **Role-specific landing pages.** Decision §1 — personal state on Home is fine; routing by role is not.

## How to use this document

- Revisit quarterly; rewrite when a phase completes, not when individual items ship.
- Track per-decision rationale in `docs/decisions.md`, not here.
- When ready to build, pop a single Phase A item into plan mode and produce a per-feature implementation plan there.
- On approval, copy this file to `docs/roadmap.md` so it lives in-repo alongside `decisions.md`.
