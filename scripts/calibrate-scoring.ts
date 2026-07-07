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
  loss: number;
}

function lossFromMetrics(metrics: {
  bucketAccuracy: number;
  rangeAccuracy: number;
  hardConstraintViolations: number;
}): number {
  return (
    (1 - metrics.bucketAccuracy) * 100 +
    (1 - metrics.rangeAccuracy) * 25 +
    metrics.hardConstraintViolations * 500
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
  return {
    params: { ...DEFAULT_SCORING_PARAMS, ...params },
    bucketAccuracy: metrics.bucketAccuracy,
    rangeAccuracy: metrics.rangeAccuracy,
    hardConstraintViolations: metrics.hardConstraintViolations,
    loss: lossFromMetrics(metrics),
  };
}

function runCoordinateSearch(): SearchResult {
  let best = evaluateParams({});

  const dimensions: Array<{ key: keyof ScoringParams; deltas: number[] }> = [
    { key: "evidenceCoefficient", deltas: [-2, -1, 0, 1, 2, 4] },
    { key: "ipExternalCoefficient", deltas: [-2, 0, 2, 4, 6] },
    { key: "hashExternalCoefficient", deltas: [-2, 0, 2] },
    { key: "hashReputationMultiplier", deltas: [-0.5, 0, 0.5] },
    { key: "abuseipdb100Multiplier", deltas: [-0.6, 0, 0.6, 1.2] },
    { key: "abuseipdb75Multiplier", deltas: [-0.4, 0, 0.4, 0.8] },
    { key: "abuseipdb50Multiplier", deltas: [-0.3, 0, 0.3] },
    { key: "domainWeakBaseMultiplier", deltas: [-0.5, 0, 0.5] },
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
  console.log("");
  console.log(`Loss: ${best.loss.toFixed(2)}`);
}

main();
