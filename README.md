# Threat Intelligence Platform

An interactive prototype of an enterprise threat intelligence platform built around the design spec in `docs/design.md`. Positioned against ThreatConnect / Anomali / Recorded Future, with a deliberately narrower scope and a sharper commitment to evidence rigor, closed-loop disposition, and per-tenant isolation.

This is a **functional UI prototype**. There is no live backend, no real Azure tenancy, no real feeds — the platform is wired against a seeded in-memory store (Zustand) so every screen behaves like a real product without needing infrastructure. Submissions persist for the session; refreshing resets state.

## Three architectural commitments (the differentiation)

1. **No bare indicators** — every submission carries or auto-generates an evidence package before becoming queryable.
2. **Closed-loop disposition** — every published indicator tracked through to whether it actually blocked an attack, with bypass causes categorized.
3. **Per-tenant isolation on Azure** — dedicated subscription, CMK, no shared data plane, no cross-tenant ML.

## What's in here

- **Triage / Dashboard** — relevance-ranked queue. Internal observation is the strongest single signal. Volume is explicitly NOT weighted; mass scanners are visually labeled and suppressed unless internally observed.
- **Indicator detail** — three-layer verdict with score + uncertainty interval + completeness. Full decomposition: per-evidence contribution, independence-weighted aggregation, completeness adjustment. Evidence cards with chain-of-custody, transitive-evidence visual distinction, closed-loop disposition. **Source resources** panel to refresh GreyNoise / VirusTotal context on existing records.
- **Submission flow** — 4-field form. Three validation layers (schema → content quality → vendor enrichment → completeness gap detection). Vendor claims surfaced as inputs, not platform conclusions. LLM is a coach, not a gatekeeper. Provisional → published with peer review.
- **Cases, Disposition, Sources, Intelligence Requirements, Threat Groups, Audit, Settings** — all live and navigable.
- **Role switcher** — flip between Viewer / Analyst / Senior Analyst / CTI Lead / Admin to see the permission model bite. Default-Viewer enforced; submission requires Analyst+; promotion requires Senior Analyst+.
- **Tenant chip** — top of every page. Shows the dedicated Azure subscription, region, and CMK story.

## Stack

- Next.js 14 (App Router) + TypeScript
- TailwindCSS + shadcn-style primitives
- Zustand for in-memory state
- Radix UI primitives + Lucide icons

## Running locally

```bash
npm install
npm run dev
# open http://localhost:3000
```

## Project structure

```
app/
  (app)/
    layout.tsx              # Sidebar + topbar shell
    dashboard/              # Relevance-ranked triage queue
    indicators/             # List + detail (verdict decomposition, evidence, disposition)
    submit/                 # 4-field submission with 3 validation layers + gap questions
    cases/                  # Case list + detail
    disposition/            # (removed — disposition is per-indicator on Activity tab)
    sources/                # Per-tenant source reliability
    intelligence-requirements/
    threat-groups/          # Alias resolution (APT29 = Cozy Bear = Midnight Blizzard)
    audit/                  # Immutable, customer-owned audit trail
    settings/               # Tenant, identity, integrations, service principals
components/
  ui/                       # Button, Card, Badge, Input, Select, Tabs, etc.
  shell/                    # Sidebar, Topbar
  verdict/                  # VerdictBar, VerdictDecomposition, EvidenceList
  triage/                   # TriageRow with relevance breakdown
lib/
  types.ts                  # Indicator, Evidence, Verdict, Disposition, Case, IR, etc.
  scoring.ts                # Three-layer verdict model
  relevance.ts              # Composite relevance computation
  validation.ts             # Schema / content / completeness validators
  rbac.ts                   # Two-role permission model (User / Admin)
  store.ts                  # Zustand session store
  seed.ts                   # Seeded dataset
  enrichment/               # On-submit + on-demand vendor enrichment (GN, VT)
  connectors/               # Adapter framework + vendor API fixtures
  integration-credentials.ts # Per-vendor credential vault (prototype: localStorage)
tests/
  enrichment.test.ts        # Orchestrator, gaps, evidence mapping
  enrichment-vendor-contracts.test.ts  # Mock API → adapter → display → storage
  enrichment-apply.test.ts  # Idempotent evidence attach on detail refresh
```

## Mapping to the design doc

| Doc section | What's implemented |
|---|---|
| §2.1 No bare indicators | `validateSchema` + required analytical context in `app/(app)/submit` |
| §2.3 Closed-loop with detection stack | Per-indicator disposition on Activity tab + Live dashboard calibration |
| §2.5 Per-tenant isolation | Topbar tenant chip, `app/(app)/settings` Tenant tab |
| §2.6 Data presentation, not summaries | No AI-generated narratives anywhere; dashboards present data |
| §2.7 Relevance over volume | `lib/relevance.ts` + dashboard ordering, mass-scanner suppression |
| §3.1–3.3 Data model | `lib/types.ts` — Indicator/Evidence/Verdict/Disposition + transitive distinction |
| §4.1–4.6 Three-layer scoring | `lib/scoring.ts` — layered contribution → aggregation → verdict assembly |
| §5.2 Provisional vs. published | Indicator state machine; promotion gated on Senior Analyst role |
| §5.5 Closed-loop disposition tracking | Bypass causes categorized in seed; Activity tab + calibration card |
| §6.2 Three validation layers | `lib/validation.ts` + submission UI with override paths; vendor enrichment before completeness gaps |
| §6.7 LLM role boundaries | Validation panel narrates the boundary; deterministic mocks; vendors surface resources, not conclusions |
| §7 Roles and permissions | `lib/rbac.ts` + role switcher in topbar + gated UI |

## What's intentionally NOT here (yet)

- A real backend / database. The seeded store is the source of truth for the prototype.
- Real RAG / feeds / Azure tenancy. The architectural story is told through UI labels and the tenant chip.
- The implementation plan / §8+ of the design doc. Those should come next, separately.
- A meeting-style free-form input — that's a Sovexa concept, not part of this platform's design.

## License

Private. All rights reserved.
