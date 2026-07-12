# Asymmetric SOC Entry — Strategy & Build Plan

_How Intellescope enters the SOC market without fighting Anomali's moat — by being the
AI-native **intelligence decision-and-alert layer** on top of the customer's existing controls._

---

## 1. Thesis

Anomali (and the legacy TIPs) are repositioning toward **deep SOC-telemetry-at-scale for large
enterprises** — their own headline is *"Built for security operations — NOT threat research."*
In doing so they are **vacating** the accessible, AI-native, analyst-empowerment space.

We do **not** enter by out-building their telemetry-at-scale moat. We enter as the layer that
**sits on top of the tools a SOC already has**: we consume what those tools see, **decide what
actually matters** using transparent intelligence + the customer's business context, and **alert
fast**. Their controls stay; the team keeps the action; **we supply the brain.**

> **Positioning line:** "We don't replace your stack or block for you. We tell you what actually
> matters, in *your* environment, right now, and *why* — faster and more precise than anyone."

---

## 2. The asymmetry (why this beats Anomali without a head-to-head fight)

| Axis | Anomali / legacy TIP | Intellescope |
|---|---|---|
| AI | Bolted-on "Copilot" over a legacy UI | AI-native — the agent does the analysis |
| Scoring | Black-box confidence number | **Transparent**: score + uncertainty band + source agreement |
| Prioritization | Configure it yourself | Business-relevance is already in the math (see §5) |
| Time-to-value | Quarter-long rollout, SIEM, SOW | Connect a data flow → prioritized alerts in minutes |
| Posture | Detect **and enforce** at scale | **Detect + alert; team decides the action** (safe, trusted) |

Each is a wedge. Stack enough wedges and in ~2 years we aren't "a cheaper Anomali" — we're the
platform Anomali customers wish they had.

---

## 3. Discipline — what we deliberately DON'T do

Staying out of these is what keeps us lean and off their moat:

- ❌ **No raw-log firehose / data lake.** That's their moat — huge storage/streaming/cost. We scope
  to detections/alerts/observables, not every log line.
- ❌ **No enforcement / auto-blocking.** Risk + trust barrier. The team owns the action.
- ❌ **No customer-authored searches.** Human-written/maintained queries = false or stale results.
  Matching logic is ours or the vendor's native detections — never the customer's hand-tuning.
- ❌ **No net-new behavioral detection engine.** That's the vendor's job; we add the intelligence
  decision + prioritization on top.

We stay the **intelligence decision layer.**

---

## 4. Architecture — the pipeline

```
INGEST (near-live) → DECIDE (intel + env context) → PRIORITIZE (relevance) → ALERT (team acts)
                                                                                     ↑
                                                        AI Environment Briefing surfaces posture
```

- **Ingest** — per-tenant **authenticated webhook** (fits serverless) + micro-batch poll fallback.
  Sources: **vendor-native detections/alerts** (CrowdStrike, Defender, Sentinel, Splunk ES notable
  events) and optional **observable streams** (DNS/proxy/firewall — domains/IPs/hashes *seen*).
  Normalize to `WorkspaceObservation`. A **queue** provides backpressure + idempotency/dedup.
- **Decide** — run our **verdict (transparent scoring)** + attribution + enrichment over each event;
  cross-reference our intel.
- **Prioritize** — `computeRelevance`: threat × **internal-observation** × **business relevance
  (asset criticality)** × PIR × attribution. The environment knowledge layer (`TenantAsset`)
  supplies the business axis.
- **Alert** — emit a prioritized **`IntelligenceAlert`** (`escalate` / `suppress-as-noise` /
  `net-new`) with the *why* + a **recommended (not enforced)** action, delivered to
  SIEM/SOAR/ticket/Slack + our UI. **The team decides.**
- **Surface** — the **AI Environment Briefing**: continuous, AI-written posture on top —
  *what hit you, what got blocked/bypassed, what's a priority, what to do.*

**Latency:** near-live (seconds–minutes) via push; SOC decisions operate in minutes, not ms — so
it's real, not marketing.

---

## 4a. Azure-native advantage (changes the plan)

We already run on Azure (Azure OpenAI + Azure compute). That does two things:

**1. It solves the one hard infra problem.** The earlier worry — "serverless can't hold persistent
streaming connections" — disappears. Use Azure's event backbone:

| Need | Azure service | Why |
|---|---|---|
| High-throughput near-live ingest | **Azure Event Hubs** | Sentinel/Defender export to it natively; purpose-built for event streams |
| Stream processing / workers | **Azure Functions** (Event Hub trigger) | Always-on, scales, no persistent-socket hack |
| Queue / backpressure / idempotency | **Azure Service Bus / Storage Queue** | Reliable, dedup, retry |
| Auth to Microsoft sources | **Managed Identity + Microsoft Graph** | No stored secrets; least-privilege |

So the ingest/queue in §4 is Azure-side infra (Event Hubs → Function → normalize → queue →
`WorkspaceObservation`), with the Cloudflare-served web app unchanged.

**2. It's the backbone for ALL sources — not a Microsoft lock-in.** Event Hubs / Functions / queue
serve *any* tool that can push, stream, or be polled. Microsoft sources just get the easiest auth
(Managed Identity / Graph); Splunk, CrowdStrike, QRadar, Elastic, SentinelOne, Palo Alto, etc. are
**first-class** via the three universal ingest patterns:

| Pattern | How it lands on Azure | Example sources |
|---|---|---|
| **Push (webhook / alert action)** | HTTP endpoint or Event Hub | Splunk alert actions, generic SOAR/EDR webhooks |
| **Stream** | Event Hub → Function trigger | CrowdStrike Streaming API, Sentinel export |
| **Poll (micro-batch)** | Function timer → vendor API | Splunk `search/jobs/export`, CrowdStrike Detects API, QRadar, Defender/Sentinel via Graph |

Every source normalizes to the **same `WorkspaceObservation` / alert schema**, so the decision
engine never knows or cares which vendor it came from.

**Strategic implication — go broad, but sequence by coverage.** The moat is the **vendor-agnostic
decision + prioritization engine**, not any single connector. Connectors are commodity adapters
into one normalized model — adding Splunk or CrowdStrike is "another adapter," not a re-architecture.
So: build the **normalized ingest gateway once**, then ship the connectors that cover the most SOCs
**first** — **Splunk + CrowdStrike + Microsoft Sentinel + Defender** (the SIEM & EDR leaders) —
then widen to QRadar / Elastic / SentinelOne / Palo Alto / Zscaler. Azure being native just means
the Microsoft ones are cheaper to build; it never limits us to them.

---

## 5. What already exists (build on it — do NOT rebuild)

The "brain" and much of the plumbing are already here:

- **Connector adapters** for Splunk / CrowdStrike / Defender / Sentinel / ServiceNow (real pull code,
  currently **fixture-gated** — not yet production-wired to a live tenant).
- **`WorkspaceObservation`** — `observed`, `encounterCount`, `dispositionOutcome`
  (blocked / bypassed / false_positive / no_encounter), `integrationId`, `sourceId`.
- **Dispositions** — closed-loop outcomes.
- **`TenantAsset`** — `criticality`, `exposure`, `businessService`, `matchKeys` +
  `correlateIndicatorToAssets`. Fed today from **ServiceNow CMDB only**.
- **`computeRelevance`** — the prioritization engine. Its weights already embody
  "vendor data is noise until it hits the business":

  | Signal | Weight |
  |---|---:|
  | **Internal observation** (seen in *your* env) | **0.30** |
  | IR / PIR alignment | 0.16 |
  | Threat-profile fit | 0.10 |
  | Activity character | 0.10 |
  | Recency | 0.08 |
  | **Asset criticality** | 0.08 |
  | Partner breadth | 0.08 |
  | CVE urgency | 0.07 |
  | **Raw verdict (vendor severity)** | **0.07** |
  | Source agreement | 0.06 |

  → "seen here" + business relevance dominate; raw global badness is 7%.

- **Transparent scoring/verdict** + uncertainty + source agreement.
- **The agent** + MCP connectors + **report/STIX/ATT&CK Navigator** engine.
- **TAXII 2.1 server** (publish intel out).
- `morning-brief`, decision records, suggested actions (already consume relevance).

**Key insight:** the two things needed for the whole strategy — **near-live observation ingest** and
**environment knowledge (assets)** — are exactly the **two inputs the relevance engine is starved
of.** Feed it, and it does what we want.

---

## 6. What's needed — the build plan (sequenced)

### Phase 0 — Foundation: make the inputs real (vendor-agnostic)
- **A. Universal ingest gateway** — one **normalized ingest layer** on the Azure backbone (Event
  Hub / Function / queue) supporting the three patterns (push / stream / poll) → `WorkspaceObservation`.
  Ship the **top connectors first — Splunk + CrowdStrike + Sentinel + Defender** — each an adapter
  into the same schema. Idempotency, dedup, rate-limit, per-tenant auth/isolation.
- **B. Environment inventory expansion** — broaden asset ingestion beyond CMDB from **many sources**:
  **cloud (Azure Resource Graph, AWS, GCP), identity (Entra, Okta, AD), CMDB, manual/CSV**, and
  **auto-discovery of assets from observations** + a "classify criticality / business service"
  flow. (Azure Resource Graph + Entra are the cheapest to build first; the layer stays multi-cloud.)
- **C. Observation-driven correlation** — link external IOC ↔ internal asset via observations
  (feeds the 30% internal-observation weight; stronger than brittle `matchKeys`).

### Phase 1 — The decision-and-alert engine
- **D. `IntelligenceAlert` + decision logic** — ingest event → verdict + relevance →
  `escalate` / `suppress` / `net-new` → prioritized alert with reasoning + recommended action.
- **E. Alert delivery** — our UI first, then SIEM/SOAR/ticket/Slack connectors.

### Phase 2 — Surfacing + AI
- **F. AI Environment Briefing** — continuous AI-written posture
  (Exposure / What changed / What's likely / What to do), grounded in observations + relevance + assets.
- **G. Agent environment-knowledge tool** — give the agent asset/criticality/observation context so
  its decisions are environment-aware.

### Phase 3 — Widen
- More ingest sources + delivery channels; forecasting / early-warning; TAXII **client** (feed
  ingestion) if buyers demand aggregation.

---

## 7. Honest risks & limits

- Depends on customers **streaming alerts/observables** to us — a connector, not a search (lower
  risk), but still setup.
- **IOC-matching is known-only**; behavioral detection stays the vendor's.
- **Prioritization quality *is* the product** — bad prioritization = more noise. The relevance
  engine + environment data must be good, or we're just another alert source.
- Per-vendor ingest/normalize **maintenance** (tracks vendor API changes).
- **Asset inventory freshness** — stale assets degrade prioritization.
- **Multi-tenant security on inbound ingest** is critical (per-tenant auth/HMAC, RLS, validation).

---

## 8. What "entry" looks like (success criteria)

1. A customer connects **one data flow** (their EDR/SIEM alert stream) in **< 30 min, no search
   writing**.
2. Within minutes they see **prioritized alerts**: *"this matters — it's hitting your P1 payment
   service and ties to tracked C2 infrastructure. Here's why; here's what we'd do."*
3. The **AI briefing** gives leadership a daily posture **without an analyst writing it**.
4. The **"needle" moment**: our prioritization surfaces the real threat their tools buried in noise.

---

## 9. The deck one-liner

> "Anomali gives a SOC a data lake and a console to configure. Intellescope gives them an AI that
> already read their environment and tells them what to do — no searches, no blocking, no six-figure
> rollout. Same job, done by the AI, on your terms."

---

## 10. Recommended first build (vendor-agnostic, sequenced by coverage)

Build the **reusable layers once**, then the top connectors — so breadth is cheap:

1. **The universal ingest gateway + normalization** (Phase 0-A) — the push/stream/poll → one
   `WorkspaceObservation` schema, on the Azure backbone. This is the reusable spine every connector
   plugs into.
2. **The top connectors, in parallel** — **Splunk, CrowdStrike, Sentinel, Defender** (the SIEM &
   EDR leaders that cover most SOCs). Microsoft ones are cheapest (Managed Identity/Graph); Splunk
   (alert action / poll) and CrowdStrike (stream / detects API) are first-class.
3. **Environment inventory** (Phase 0-B) — multi-source assets (Resource Graph/Entra first as
   cheapest, plus AWS/GCP/Okta/CMDB/manual) + auto-discovery from observations.

All converge on the **decision-and-alert engine (Phase 1)**.

Pitch: **"The AI intelligence layer for your SOC — Splunk, CrowdStrike, Sentinel, Defender, and
more. Connect a data flow, and it tells you what actually matters in your environment, right now,
and why."**
