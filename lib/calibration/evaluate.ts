// Calibration evaluation harness — bucket accuracy, range hits, hard constraints.

import { computeVerdict, SCORE_FLOOR_CRITICAL, SCORE_FLOOR_HIGH, SCORE_FLOOR_MEDIUM } from "../scoring";
import { resetScoringParams, setScoringParams, type ScoringParams } from "../scoring-params";
import { scoreInBucket } from "./analyst-rubric";
import { CALIBRATION_NOW } from "./fixtures";
import type {
  CalibrationCase,
  CalibrationEvaluationResult,
  CalibrationMetrics,
} from "./types";
import type { Bucket } from "../types";

function actualBucketFromScore(score: number): Bucket {
  if (score === 0) return "benign";
  if (score < SCORE_FLOOR_MEDIUM) return "low";
  if (score < SCORE_FLOOR_HIGH) return "medium";
  if (score < SCORE_FLOOR_CRITICAL) return "high";
  return "critical";
}

function checkHardConstraints(
  calibrationCase: CalibrationCase,
  score: number,
  bucket: Bucket
): string[] {
  const violations: string[] = [];
  for (const constraint of calibrationCase.hardConstraints ?? []) {
    if (constraint === "no_high_external" && calibrationCase.scope === "external") {
      if (bucket === "high" || bucket === "critical" || score >= SCORE_FLOOR_HIGH) {
        violations.push("no_high_external");
      }
    }
    if (constraint === "must_high_full" && calibrationCase.scope === "full") {
      if (bucket !== "high" && bucket !== "critical") {
        violations.push("must_high_full");
      }
    }
    if (constraint === "must_high_external" && calibrationCase.scope === "external") {
      if (bucket !== "high" && bucket !== "critical" && score < SCORE_FLOOR_HIGH) {
        violations.push("must_high_external");
      }
    }
    if (constraint === "must_benign_external" && calibrationCase.scope === "external") {
      if (score !== 0 || bucket !== "benign") {
        violations.push("must_benign_external");
      }
    }
    // Oracle-truth direction: an oracle-confirmed-malicious IOC must be flagged
    // (medium+); a confirmed-benign one must not be. Softer than must_benign
    // (which demands score 0) — the oracle asserts direction, not exact severity.
    if (constraint === "must_not_low_external" && calibrationCase.scope === "external") {
      if (score < SCORE_FLOOR_MEDIUM) {
        violations.push("must_not_low_external");
      }
    }
    if (constraint === "must_low_external" && calibrationCase.scope === "external") {
      if (score >= SCORE_FLOOR_MEDIUM) {
        violations.push("must_low_external");
      }
    }
    // Observed dual-use-infra ceiling guard: HIGH is allowed (engine-intended for
    // abused shared infra), CRITICAL is not — corroboration depth must not clear it.
    if (constraint === "must_not_critical_external" && calibrationCase.scope === "external") {
      if (score >= SCORE_FLOOR_CRITICAL) {
        violations.push("must_not_critical_external");
      }
    }
  }
  return violations;
}

function scoreInExpectedRange(score: number, range?: [number, number]): boolean {
  if (!range) return true;
  const [min, max] = range;
  return score >= min && score <= max;
}

export function evaluateCalibrationCase(
  calibrationCase: CalibrationCase,
  // PINNED CLOCK: default to CALIBRATION_NOW, not wall-clock. The corpus evidence
  // is dated CALIBRATION_NOW; scoring it against `new Date()` applied a growing
  // time-decay (≈41 days by 2026-07-26) that made the gate a measurement
  // instrument WITH A CLOCK IN IT — today's bucketAccuracy was not comparable to
  // last week's because the decay, not the engine or corpus, had moved. Pinning
  // makes every pre/post number in corpus-version.ts a like-for-like comparison.
  // Decay behaviour is covered separately (see tests/calibration-decay.test.ts).
  now: string = CALIBRATION_NOW
): CalibrationEvaluationResult {
  const verdict = computeVerdict(
    calibrationCase.indicator,
    calibrationCase.evidence,
    calibrationCase.sources,
    new Date(now),
    { scoringScope: calibrationCase.scope }
  );
  const actualBucket = actualBucketFromScore(verdict.score);
  const hardConstraintViolations = checkHardConstraints(
    calibrationCase,
    verdict.score,
    actualBucket
  );

  return {
    caseId: calibrationCase.id,
    expectedBucket: calibrationCase.expectedBucket,
    actualBucket,
    score: verdict.score,
    bucketMatch: actualBucket === calibrationCase.expectedBucket,
    rangeMatch: scoreInExpectedRange(verdict.score, calibrationCase.expectedScoreRange),
    hardConstraintViolations,
    rationale: calibrationCase.rationale,
  };
}

export function evaluateCalibrationCorpus(
  cases: CalibrationCase[],
  options?: { now?: string; params?: Partial<ScoringParams> }
): CalibrationMetrics {
  resetScoringParams();
  if (options?.params) {
    setScoringParams(options.params);
  }

  const now = options?.now ?? CALIBRATION_NOW;
  const results = cases.map((calibrationCase) => evaluateCalibrationCase(calibrationCase, now));
  const disagreements = results.filter(
    (result) =>
      !result.bucketMatch ||
      !result.rangeMatch ||
      result.hardConstraintViolations.length > 0
  );

  const confusion: CalibrationMetrics["confusion"] = {};
  for (const result of results) {
    const row = confusion[result.expectedBucket] ?? {};
    row[result.actualBucket] = (row[result.actualBucket] ?? 0) + 1;
    confusion[result.expectedBucket] = row;
  }

  const bucketMatches = results.filter((result) => result.bucketMatch).length;
  const rangeMatches = results.filter((result) => result.rangeMatch).length;
  const hardConstraintViolations = results.reduce(
    (count, result) => count + result.hardConstraintViolations.length,
    0
  );

  const provenanceMix: CalibrationMetrics["provenanceMix"] = {
    rubric: 0,
    rubric_override: 0,
    oracle_observed: 0,
  };
  for (const calibrationCase of cases) {
    provenanceMix[calibrationCase.labelProvenance ?? "rubric"] += 1;
  }

  resetScoringParams();

  return {
    total: results.length,
    bucketAccuracy: results.length === 0 ? 0 : bucketMatches / results.length,
    rangeAccuracy: results.length === 0 ? 0 : rangeMatches / results.length,
    hardConstraintViolations,
    confusion,
    disagreements,
    provenanceMix,
  };
}

export function formatCalibrationReport(metrics: CalibrationMetrics): string {
  const observedShare =
    metrics.total === 0 ? 0 : (metrics.provenanceMix.oracle_observed / metrics.total) * 100;
  const lines = [
    `Calibration corpus: ${metrics.total} cases`,
    `Bucket accuracy: ${(metrics.bucketAccuracy * 100).toFixed(1)}%`,
    `Score-range accuracy: ${(metrics.rangeAccuracy * 100).toFixed(1)}%`,
    `Hard-constraint violations: ${metrics.hardConstraintViolations}`,
    `Label provenance: ${metrics.provenanceMix.rubric} rubric · ` +
      `${metrics.provenanceMix.rubric_override} rubric-override · ` +
      `${metrics.provenanceMix.oracle_observed} observed ` +
      `(${observedShare.toFixed(1)}% of accuracy measures reality, rest measures the rubric)`,
    "",
    "Top disagreements:",
  ];

  for (const disagreement of metrics.disagreements.slice(0, 15)) {
    lines.push(
      `  ${disagreement.caseId}: expected ${disagreement.expectedBucket}, got ${disagreement.actualBucket} (score ${disagreement.score}) — ${disagreement.rationale}`
    );
  }

  return lines.join("\n");
}

export { actualBucketFromScore, scoreInBucket };
