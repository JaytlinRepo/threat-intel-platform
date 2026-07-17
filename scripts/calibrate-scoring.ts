// Offline calibration optimizer — coordinate search over transparent scoring params.

import { buildCalibrationCorpus } from "../lib/calibration/corpus";
import { evaluateCalibrationCorpus, formatCalibrationReport } from "../lib/calibration/evaluate";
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
  resetScoringParams();
  setScoringParams(params);
  const metrics = evaluateCalibrationCorpus(buildCalibrationCorpus());
  resetScoringParams();
  const { perBucket, minBucket } = perBucketPrecision(metrics.confusion);
  return {
    params: { ...DEFAULT_SCORING_PARAMS, ...params },
    bucketAccuracy: metrics.bucketAccuracy,
    rangeAccuracy: metrics.rangeAccuracy,
    hardConstraintViolations: metrics.hardConstraintViolations,
    perBucket,
    minBucket,
    loss: lossFromMetrics({ ...metrics, minBucket }),
  };
}

function runCoordinateSearch(): SearchResult {
  let best = evaluateParams({});

  // Strong-single-vendor multipliers get wide ranges — the dominant error was
  // AbuseIPDB≥75% / strong-VT single signals under-scoring below the medium floor.
  const dimensions: Array<{ key: keyof ScoringParams; deltas: number[] }> = [
    { key: "evidenceCoefficient", deltas: [-2, 0, 2, 4, 6, 8] },
    { key: "ipExternalCoefficient", deltas: [-2, 0, 2, 4, 6, 10, 14] },
    { key: "ipStrongVtMultiplier", deltas: [0, 1.4, 3.4, 5.4, 8.4] },
    { key: "domainStrongVtMultiplier", deltas: [0, 1.8, 3.8, 5.8, 7.8] },
    { key: "hashExternalCoefficient", deltas: [-2, 0, 2] },
    { key: "hashReputationMultiplier", deltas: [-0.5, 0, 0.5] },
    { key: "abuseipdb100Multiplier", deltas: [0, 2, 4, 6, 8, 11, 15] },
    { key: "abuseipdb75Multiplier", deltas: [0, 1.25, 2.75, 4.25, 6.25, 9.25] },
    { key: "abuseipdb50Multiplier", deltas: [0, 0.6, 1.2, 1.8, 2.4] },
    { key: "domainWeakBaseMultiplier", deltas: [0, 0.5, 1, 1.5, 2, 2.5] },
    { key: "neutralSourceOpposeWeight", deltas: [-0.1, 0, 0.1] },
  ];

  let improved = true;
  while (improved) {
    improved = false;
    for (const dimension of dimensions) {
      const center = best.params[dimension.key];
      for (const value of gridValues(center, dimension.deltas)) {
        const candidate = evaluateParams({ ...best.params, [dimension.key]: value });
        if (candidate.loss < best.loss) {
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
  resetScoringParams();
  setScoringParams(best.params);
  const report = evaluateCalibrationCorpus(buildCalibrationCorpus());
  resetScoringParams();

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
  console.log(`Loss: ${best.loss.toFixed(2)}`);
}

main();
