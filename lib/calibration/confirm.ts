// Calibration confirmation pass — validates the full ~500-case corpus against the rubric.

import { buildCalibrationCorpus, corpusSummary } from "./corpus";
import { evaluateCalibrationCorpus, formatCalibrationReport } from "./evaluate";
import { RUBRIC_SIGNAL_TIERS } from "./rubric-research";
import { DEFAULT_SCORING_PARAMS } from "../scoring-params";

export interface CalibrationConfirmation {
  passed: boolean;
  summary: ReturnType<typeof corpusSummary>;
  metrics: ReturnType<typeof evaluateCalibrationCorpus>;
  report: string;
}

const MIN_CASES = 500;
const MIN_BUCKET_ACCURACY = 0.9;

export function runCalibrationConfirmation(): CalibrationConfirmation {
  const summary = corpusSummary();
  const metrics = evaluateCalibrationCorpus(buildCalibrationCorpus());
  const passed =
    summary.total >= MIN_CASES &&
    metrics.bucketAccuracy >= MIN_BUCKET_ACCURACY &&
    metrics.hardConstraintViolations === 0;

  const report = [
    "=== Calibration confirmation ===",
    `Research tiers: ${RUBRIC_SIGNAL_TIERS.length} (${RUBRIC_SIGNAL_TIERS.map((t) => t.id).join(", ")})`,
    `Corpus: ${summary.synthetic} synthetic + ${summary.seed} seed + ${summary.live} live + ${summary.research} research = ${summary.total}`,
    `Coefficients: ip=${DEFAULT_SCORING_PARAMS.ipExternalCoefficient}, abuse100=${DEFAULT_SCORING_PARAMS.abuseipdb100Multiplier}, vtStrong=${DEFAULT_SCORING_PARAMS.ipStrongVtMultiplier}`,
    "",
    formatCalibrationReport(metrics),
    "",
    `GATE: ${passed ? "PASS" : "FAIL"} (≥${MIN_CASES} cases, ≥${MIN_BUCKET_ACCURACY * 100}% bucket accuracy, 0 hard-constraint violations)`,
  ].join("\n");

  return { passed, summary, metrics, report };
}
