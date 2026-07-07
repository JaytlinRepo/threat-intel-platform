# Threat score calibration report

Generated from the hybrid calibration corpus and tuned transparent rule-model coefficients.

## Corpus composition (confirmation pass)

| Segment | Cases | Source |
|---------|------:|--------|
| Synthetic templates | 337 | `lib/calibration/synthetic-corpus.ts` |
| Seed anchors | 35 | `lib/seed.ts` + `lib/seed-expanded.ts` |
| Live snapshot | 100 | `lib/calibration/live-corpus.snapshot.json` |
| Research anchors | 28 | `lib/calibration/research-anchors.ts` |
| **Total** | **500** | `lib/calibration/corpus.ts` |

## Research knowledge base

Signal tiers are documented in `lib/calibration/rubric-research.ts` — seven tiers
grounded in senior-analyst practice and vendor band semantics:

| Tier | External bucket | Key observables |
|------|-----------------|-----------------|
| Benign clean consensus | benign | VT 0 / AbuseIPDB 0% / GN benign |
| Noise / mass scanner | low (≤350) | `isMassScanner` + contradicting GN |
| Weak VT dissent | low | VT 1–14% engines, no AbuseIPDB ≥75% |
| Moderate single vendor | medium | AbuseIPDB ≥75% or VT ≥15% |
| Strong multi-source | high | ≥3 dimensions or campaign context |
| Tenant confirmed | high (full scope) | Internal telemetry + optional vendor |
| Known false positive | low external | Must not read High without tenant |

Threshold constants: `VT_STRONG_DETECTION_RATIO` (0.15), `ABUSEIPDB_MODERATE_MIN_PCT` (75),
`ABUSEIPDB_HIGH_MIN_PCT` (90), `ABUSEIPDB_WEAK_MIN_PCT` (40).

## Methodology

1. **Rubric** — `lib/calibration/analyst-rubric.ts` implements tiers from `rubric-research.ts`.
2. **Synthetic core** — deterministic vendor-claim templates (VT, AbuseIPDB, GreyNoise, hash, splits, tenant flags).
3. **Live snapshot** — fixture-shaped enrichment for reference/probe IOCs (`scripts/calibration-enrich-live.ts`).
4. **Research anchors** — explicit labeled scenario per tier for regression traceability.
5. **Optimizer** — `scripts/calibrate-scoring.ts` coordinate-search on `lib/scoring-params.ts`.
6. **Confirmation** — `scripts/calibration-confirm.ts` gates ≥500 cases, ≥90% bucket accuracy, 0 hard-constraint violations.

## Results (confirmation pass — 500 cases)

| Metric | Value |
|--------|------:|
| Bucket accuracy | **92.4%** |
| Score-range accuracy | 83.6% |
| Hard-constraint violations | **0** |

## Chosen coefficients (`DEFAULT_SCORING_PARAMS`)

| Parameter | Value | Role |
|-----------|------:|------|
| `evidenceCoefficient` | 12 | Layer-3 evidence scale |
| `ipExternalCoefficient` | 16 | IP vendor reputation path |
| `ipStrongVtMultiplier` | 4.6 | VT ≥15% supporting on IPs |
| `domainStrongVtMultiplier` | 6.2 | VT ≥15% supporting on domains/URLs |
| `abuseipdb100Multiplier` | 5.0 | 100% AbuseIPDB supporting |
| `abuseipdb75Multiplier` | 3.75 | ≥75% AbuseIPDB supporting |
| `abuseipdb50Multiplier` | 1.8 | ≥50% AbuseIPDB supporting |
| `neutralSourceOpposeWeight` | 0.35 | Consensus dampening for neutral vendors |
| `vtStrongMaliciousRatio` | 0.15 | Strong VT band threshold |

## Regression anchors (manual checks)

| IOC / case | Expected behavior |
|------------|-------------------|
| Weak VT dissent (`so1cool.com`-class) | **Low** partial credit |
| 100% AbuseIPDB | **Medium** (~200–400) |
| Clean IP consensus | **Benign** (score 0) |
| `ind_001` full scope | **High/Critical** with tenant telemetry |
| `ind_009` external | **Not high** (false-positive anchor) |

## Re-run calibration

```bash
npm test -- tests/scoring-calibration.test.ts
npx tsx scripts/calibration-confirm.ts      # full 500-case confirmation gate
npx tsx scripts/calibrate-scoring.ts          # coefficient optimizer
npx tsx scripts/calibration-enrich-live.ts    # refresh live snapshot
```
