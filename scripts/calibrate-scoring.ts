// Offline calibration optimizer — coordinate search over transparent scoring params.

import { buildCalibrationCorpus } from "../lib/calibration/corpus";
import { evaluateCalibrationCorpus, formatCalibrationReport } from "../lib/calibration/evaluate";
import {
  evaluateOracleGroundTruth,
  type OracleGroundTruthMetrics,
} from "../lib/calibration/oracle-anchored-corpus";
import {
  DEFAULT_SCORING_PARAMS,
  resetScoringParams,
  setScoringParams,
  type ScoringParams,
} from "../lib/scoring-params";

interface SearchResult {
  params: ScoringParams;
  bucketAccuracy: number;
  rangeAccuracy: number;
  hardConstraintViolations: number;
  perBucket: Record<string, number>;
  minBucket: number;
  loss: number;
  /** Oracle-anchored (reality-labeled) direction metrics for this candidate,
   *  scored under the SAME params. The gate ordering (see acceptCandidate) treats
   *  these as DOMINANT over the rubric loss. Empty when no snapshot is present —
   *  the ordering then degrades to pure rubric loss, honestly inert rather than
   *  fabricating a reality signal that isn't there. */
  oracle: OracleGroundTruthMetrics;
}

/**
 * EXPLICIT GATE ORDERING — oracle-anchored reality ABOVE the rubric metric.
 *
 * The rubric corpus is 0% observed and shares the engine's threshold constants,
 * so its bucketAccuracy measures agreement-with-rubric, not accuracy. The oracle
 * track is labeled by held-out reality feeds. When the two conflict, reality wins:
 * a candidate that improves rubric accuracy while degrading oracle DIRECTION is
 * REJECTED regardless of the rubric number. This encodes, as a RULE, the judgment
 * that "maliciousRecall 0.5→0 is signal; a 0.02 rubric wobble is noise."
 *
 * Returns >0 if `a` is oracle-better than `b`, <0 if worse, 0 if tied. Compared
 * lexicographically: maliciousRecall (catching real malicious IOCs) first, then
 * benignSpecificity, then blended directionAccuracy. Null recall/specificity means
 * "no positives/negatives of that class to judge" → skip to the next term rather
 * than penalize. With an empty snapshot every term ties → the rule is inert.
 */
function compareOracle(a: OracleGroundTruthMetrics, b: OracleGroundTruthMetrics): number {
  if (a.maliciousRecall !== null && b.maliciousRecall !== null && a.maliciousRecall !== b.maliciousRecall) {
    return Math.sign(a.maliciousRecall - b.maliciousRecall);
  }
  if (
    a.benignSpecificity !== null &&
    b.benignSpecificity !== null &&
    a.benignSpecificity !== b.benignSpecificity
  ) {
    return Math.sign(a.benignSpecificity - b.benignSpecificity);
  }
  return Math.sign(a.directionAccuracy - b.directionAccuracy);
}

/** Selection under the gate ordering: accept `candidate` over `best` iff it does
 *  NOT regress the oracle track, AND either strictly improves it (oracle dominates
 *  — accepted even if the rubric loss is worse) or, on an oracle tie, lowers the
 *  rubric loss. An oracle regression is rejected outright, whatever the rubric says. */
function acceptCandidate(candidate: SearchResult, best: SearchResult): boolean {
  const oracleCmp = compareOracle(candidate.oracle, best.oracle);
  if (oracleCmp < 0) return false;
  if (oracleCmp > 0) return true;
  return candidate.loss < best.loss;
}

/** Score the oracle-anchored track under an explicit params override. The oracle
 *  evaluator reads global scoring params through computeVerdict, so bracket the
 *  call with set/reset — mirroring evaluateCalibrationCorpus's own discipline. */
function evaluateOracleUnderParams(params: Partial<ScoringParams>): OracleGroundTruthMetrics {
  resetScoringParams();
  setScoringParams(params);
  try {
    return evaluateOracleGroundTruth();
  } finally {
    resetScoringParams();
  }
}

/** Per-PREDICTED-bucket precision from the confusion matrix ("benign" folded to
 *  "low", since it is never surfaced as a bucket). This is the reliability the
 *  runtime confidence cap (MODEL_BUCKET_CALIBRATION) is derived from. */
function perBucketPrecision(confusion: Record<string, Record<string, number>>): {
  perBucket: Record<string, number>;
  minBucket: number;
} {
  const fold = (b: string) => (b === "benign" ? "low" : b);
  const tally: Record<string, { ok: number; total: number }> = {};
  for (const expected of Object.keys(confusion)) {
    for (const predicted of Object.keys(confusion[expected])) {
      const pr = fold(predicted);
      const n = confusion[expected][predicted];
      tally[pr] = tally[pr] ?? { ok: 0, total: 0 };
      tally[pr].total += n;
      if (pr === fold(expected)) tally[pr].ok += n;
    }
  }
  const perBucket: Record<string, number> = {};
  for (const b of ["low", "medium", "high", "critical"]) {
    perBucket[b] = tally[b] ? tally[b].ok / tally[b].total : 1;
  }
  return { perBucket, minBucket: Math.min(...Object.values(perBucket)) };
}

// Target: every bucket ≥90% reliability. The min-bucket term dominates so the
// search lifts the weakest bucket rather than trading it for overall accuracy.
function lossFromMetrics(metrics: {
  bucketAccuracy: number;
  rangeAccuracy: number;
  hardConstraintViolations: number;
  minBucket: number;
}): number {
  return (
    (1 - metrics.minBucket) * 400 +
    (1 - metrics.bucketAccuracy) * 80 +
    (1 - metrics.rangeAccuracy) * 20 +
    metrics.hardConstraintViolations * 1000
  );
}

function gridValues<T extends number>(center: T, deltas: number[]): T[] {
  const values = new Set<number>(deltas.map((delta) => center + delta));
  values.add(center);
  return Array.from(values).filter((value) => value > 0) as T[];
}

function evaluateParams(params: Partial<ScoringParams>): SearchResult {
  // Overrides MUST ride through the options.params channel: evaluateCalibrationCorpus
  // calls resetScoringParams() on entry, so a prior setScoringParams() here would be
  // wiped before any case is scored (every candidate would silently evaluate at
  // defaults, and the search could never move). Pass params in explicitly.
  const metrics = evaluateCalibrationCorpus(buildCalibrationCorpus(), { params });
  const { perBucket, minBucket } = perBucketPrecision(metrics.confusion);
  return {
    params: { ...DEFAULT_SCORING_PARAMS, ...params },
    bucketAccuracy: metrics.bucketAccuracy,
    rangeAccuracy: metrics.rangeAccuracy,
    hardConstraintViolations: metrics.hardConstraintViolations,
    perBucket,
    minBucket,
    loss: lossFromMetrics({ ...metrics, minBucket }),
    oracle: evaluateOracleUnderParams(params),
  };
}

function runCoordinateSearch(): SearchResult {
  let best = evaluateParams({});

  // BIDIRECTIONAL ranges. The 2026-07-16 fit only searched UPWARD (the error then
  // was under-scoring). Post decay-pin (corpus 1.6.0) the error is the opposite —
  // params fit to ~41d-decayed evidence OVER-score fresh evidence — so the
  // strong-single-vendor multipliers must be free to move DOWN as well as up, or
  // the search returns the (over-scoring) defaults unchanged.
  const dimensions: Array<{ key: keyof ScoringParams; deltas: number[] }> = [
    { key: "evidenceCoefficient", deltas: [-6, -4, -2, 0, 2, 4, 6, 8] },
    { key: "ipExternalCoefficient", deltas: [-8, -6, -4, -2, 0, 2, 4, 6, 10, 14] },
    { key: "ipStrongVtMultiplier", deltas: [-4.5, -3.5, -2.5, -1.5, -1, 0, 1.4, 3.4, 5.4, 8.4] },
    { key: "domainStrongVtMultiplier", deltas: [-6, -5, -4, -3, -2, -1, 0, 1.8, 3.8, 5.8, 7.8] },
    { key: "hashExternalCoefficient", deltas: [-4, -2, 0, 2] },
    { key: "hashReputationMultiplier", deltas: [-1, -0.5, 0, 0.5] },
    { key: "abuseipdb100Multiplier", deltas: [-5, -4, -3, -2, -1, 0, 2, 4, 6, 8, 11, 15] },
    { key: "abuseipdb75Multiplier", deltas: [-4, -3.5, -3, -2.5, -2, -1, 0, 1.25, 2.75, 4.25, 6.25, 9.25] },
    { key: "abuseipdb50Multiplier", deltas: [-1.9, -1.4, -0.9, -0.4, 0, 0.6, 1.2, 1.8, 2.4] },
    { key: "domainWeakBaseMultiplier", deltas: [-2.5, -2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2, 2.5] },
    { key: "neutralSourceOpposeWeight", deltas: [-0.2, -0.1, 0, 0.1, 0.2] },
  ];

  let improved = true;
  while (improved) {
    improved = false;
    for (const dimension of dimensions) {
      const center = best.params[dimension.key];
      for (const value of gridValues(center, dimension.deltas)) {
        const candidate = evaluateParams({ ...best.params, [dimension.key]: value });
        // Gate ordering: oracle reality dominates the rubric loss (see acceptCandidate).
        if (acceptCandidate(candidate, best)) {
          best = candidate;
          improved = true;
        }
      }
    }
  }

  return best;
}

function main(): void {
  const best = runCoordinateSearch();
  // Same channel discipline as evaluateParams — pass params, don't setScoringParams
  // then call bare (evaluateCalibrationCorpus would reset first and report defaults).
  const report = evaluateCalibrationCorpus(buildCalibrationCorpus(), { params: best.params });

  console.log("Best scoring params:");
  console.log(JSON.stringify(best.params, null, 2));
  console.log("");
  console.log(formatCalibrationReport(report));
  console.log(
    "Per-bucket reliability: " +
      Object.entries(best.perBucket)
        .map(([b, v]) => `${b}=${(v * 100).toFixed(1)}%`)
        .join("  ")
  );
  console.log("");
  const o = best.oracle;
  const pct = (v: number | null) => (v === null ? "n/a (no positives)" : `${(v * 100).toFixed(1)}%`);
  console.log(
    `Oracle track (reality-labeled, DOMINATES rubric): ${o.total} cases · ` +
      `maliciousRecall=${pct(o.maliciousRecall)} · benignSpecificity=${pct(o.benignSpecificity)} · ` +
      `direction=${pct(o.directionAccuracy)}` +
      (o.total === 0 ? "  [snapshot empty → gate ordering inert, rubric loss only]" : "")
  );
  console.log("");
  console.log(`Loss: ${best.loss.toFixed(2)}`);
}

main();
