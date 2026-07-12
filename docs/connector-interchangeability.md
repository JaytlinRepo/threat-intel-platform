# Connector interchangeability — plug in whatever the tenant already has

**Thesis:** a tenant should light up the detect-and-alert experience with *whatever
EDR/SIEM they already own* — Splunk, CrowdStrike, Sentinel, Defender, the next one —
without us rebuilding the pipeline per vendor. The customer picks from a gallery,
clicks connect, and the same alerts appear. This doc is how that works today and
where the quality-of-life wins are.

## The one idea that makes it work: normalize at the edge, stay vendor-agnostic everywhere else

Every vendor speaks a different dialect. Splunk returns `index=notable | stats`
rows; CrowdStrike returns detections with `pattern_disposition_details`; Sentinel
returns incidents. **The adapter is the only place that knows the dialect.** It
translates the vendor payload into two normalized records and nothing downstream
ever sees the vendor again:

- `NormalizedWorkspaceObservation` — "this IOC was seen in the environment, N
  times, and the control did X" (the environment-truth signal).
- `NormalizedClaim` — "this vendor asserts this IOC is bad" (intel).

Scoring → relevance → the act-now alert engine consume only these. So the moment a
new adapter emits `NormalizedWorkspaceObservation`, that vendor is a first-class
detect-and-alert source — no pipeline changes. This is already proven: the
identical end-to-end harness produces the **same alerts** from a Splunk feed
([tests/splunk-pipeline-e2e.test.ts](../tests/splunk-pipeline-e2e.test.ts)) and a
CrowdStrike feed ([tests/crowdstrike-pipeline.test.ts](../tests/crowdstrike-pipeline.test.ts)).

```
Splunk row      ─┐                                    ┌─ scoring
CrowdStrike det ─┼─→ adapter.normalize() ─→ Normalized┼─ relevance   ─→ act-now alert
Sentinel incid  ─┘        (vendor-specific)  Observation└─ auto-create   (vendor-agnostic)
```

## The disposition vocabulary is the interchangeability contract

The highest-value signal isn't "is this IOC bad" (vendors already say that) — it's
**what happened to it in THIS environment**. Every vendor expresses that
differently; each adapter maps its native field into our shared `DispositionOutcome`:

| Our outcome | Splunk ES (`action`/`disposition`) | CrowdStrike (`pattern_disposition_details`) | Meaning |
|---|---|---|---|
| `blocked` | blocked / denied / prevented | `prevent` · `quarantine_file` · `kill_process` | control caught it |
| `bypassed` | bypassed / allowed (+ `failure_reason`) | `policy_disabled` · `blocking_unsupported` · detect-only | **control gap** — got through |
| `false_positive` | false_positive / benign | analyst-dispositioned FP | suppress — never scores or alerts |
| `pending` | open / in_progress | (default) | under triage |
| `no_encounter` | no_match | — | searched, not seen |

`bypassed` is the money signal and it escalates hardest (critical · "Contain") no
matter which vendor reported it — Splunk `proxy_policy_override` and CrowdStrike
`policy_disabled` land in exactly the same place. A bypass on an IOC the tenant
wasn't even tracking **auto-creates** a provisional indicator so the gap still
surfaces (works identically across vendors).

Adding a vendor's disposition mapping is a ~15-line function
([workspace-observation-map.ts](../lib/connectors/workspace-observation-map.ts) for
Splunk, [crowdstrike-detections.ts](../lib/connectors/crowdstrike-detections.ts) for
Falcon). That's the entire per-vendor lift for detect-and-alert.

## What an adapter is (the whole surface area)

One file per vendor implementing the `Adapter` contract
([lib/connectors/types.ts](../lib/connectors/types.ts)):

- **`descriptor`** — `authFields` drive the "Connect" form automatically (no bespoke
  UI per vendor); `pullOutput` declares whether it yields observations, claims,
  assets, or `both`; `defaultPollIntervalMinutes` respects the vendor's rate limit.
- **`pull(ctx)`** — fetch + normalize. **Fixture-first:** every adapter returns
  realistic sample data when unconfigured, so the connector is demoable and
  testable before a single credential exists.
- **`push(ctx, cmd)`** — optional, for D&R vendors that accept block commands.

The runner ([runner.ts](../lib/connectors/runner.ts)) is vendor-agnostic and the
registry ([registry.ts](../lib/connectors/registry.ts)) is a one-line wire-up. New
vendor = one adapter file + one registry line.

## Capability tiers — set expectations honestly in the gallery

Not every vendor gives us everything. The `pullOutput` + `push` capabilities let the
gallery show what each connector actually lights up:

| Capability | Fed by | Lights up |
|---|---|---|
| **Environment observations** | Splunk ES, CrowdStrike, Sentinel, Defender | detect-and-alert, control-gap escalation, auto-create |
| **Intel claims** | Mandiant, VirusTotal, Recorded Future, OTX, MISP, abuse.ch, GreyNoise | verdict/enrichment |
| **Asset inventory** | ServiceNow CMDB | environment knowledge / business relevance |
| **Outbound push** | CrowdStrike, Defender, Splunk | (optional) block-command delivery |

**The onboarding promise: connect *any one* environment-observation source and the
detect-and-alert experience turns on.** Splunk-only, CrowdStrike-only, or both —
same result. Add an intel source and verdicts sharpen; add a CMDB and business
relevance sharpens. Nothing is all-or-nothing.

## Quality-of-life roadmap (the "easy connectors" work)

Grounded in the architecture above — each is additive, none touches the pipeline:

1. **Capability-tagged gallery** *(small)* — render the table above from adapter
   descriptors so a tenant sees "connect one of these to activate alerting" instead
   of a flat vendor list. Surface fixture output as a live preview before they
   authenticate.
2. **Connection test on save** *(small)* — a `pull()` dry-run against real creds that
   reports auth/rate-limit/field-mapping health distinctly (the `AdapterError` kinds
   already exist for this).
3. **Live pull hardening, vendor by vendor** *(medium)* — promote each D&R adapter's
   detections pull from fixture → live (Splunk export is wired; CrowdStrike's
   two-step Alerts API, Sentinel incidents, Defender are next). The normalizer and
   tests already exist; only the fetch changes.
4. **Disposition-mapping overrides** *(small)* — let a tenant remap an odd native
   status string to our vocabulary from the UI (the `bypassCauseMapping` hook on
   `AdapterContext` is already threaded for this).
5. **Auto-detect what the tenant has** *(medium)* — since we're Azure-native, offer a
   one-click "scan my tenant" that proposes connectors from what's discoverable
   (Sentinel workspaces, Defender, marketplace integrations), turning connector setup
   from a hunt into a confirm.
6. **Field-mapping fallback report** *(small)* — when a pull yields rows we couldn't
   extract an observable from, surface a "3 rows unmapped — here's why" panel so odd
   schemas are visible, not silently dropped.

The strategic point: because the contract is `NormalizedWorkspaceObservation`, every
one of these is connector-ergonomics work, not pipeline work. The hard part (turning
environment truth into prioritized alerts) is done once and shared by every vendor.
