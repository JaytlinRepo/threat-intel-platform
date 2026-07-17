/**
 * Outcome-ledger metrics — the headline numbers that make the model a product:
 *   - calibration curve: of what we scored in band X, how much was later confirmed
 *     malicious (the "when we say 80% it's bad 80% of the time" reliability diagram);
 *   - lead time: how many days our score preceded the public/oracle confirmation;
 *   - blind spots: LOW-scored indicators the oracle later confirmed malicious —
 *     the population triage never surfaces.
 *
 * All pure — operate on `LabeledOutcome[]` from the ledger join.
 */

import type { Bucket } from "@/lib/types";
import type { LabeledOutcome } from "./ledger";

export interface CalibrationBin {
  label: string;
  scoreLow: number;
  scoreHigh: number;
  total: number;
  /** Of `total`, how many the oracle revealed (malicious or benign). */
  revealed: number;
  confirmedMalicious: number;
  /** Confirmed-malicious ÷ revealed — the observed malicious rate for the band.
   *  null when nothing in the band was revealed yet (censored). */
  observedMaliciousRate: number | null;
}

const SCORE_BANDS: Array<{ label: string; low: number; high: number }> = [
  { label: "0–100", low: 0, high: 100 },
  { label: "100–200", low: 100, high: 200 },
  { label: "200–350", low: 200, high: 350 },
  { label: "350–500", low: 350, high: 500 },
  { label: "500–650", low: 500, high: 650 },
  { label: "650–800", low: 650, high: 800 },
  { label: "800–1000", low: 800, high: 1001 },
];

/** Reliability diagram by score band: observed confirmed-malicious rate per band.
 *  A well-calibrated model is monotonic increasing. */
export function calibrationCurve(labeled: LabeledOutcome[]): CalibrationBin[] {
  return SCORE_BANDS.map((band) => {
    const inBand = labeled.filter(
      (l) => l.verdict.score >= band.low && l.verdict.score < band.high
    );
    const revealed = inBand.filter((l) => l.outcome.disposition !== "unrevealed");
    const confirmedMalicious = revealed.filter(
      (l) => l.outcome.disposition === "confirmed_malicious"
    ).length;
    return {
      label: band.label,
      scoreLow: band.low,
      scoreHigh: band.high,
      total: inBand.length,
      revealed: revealed.length,
      confirmedMalicious,
      observedMaliciousRate: revealed.length === 0 ? null : confirmedMalicious / revealed.length,
    };
  });
}

/** Monotonicity of the calibration curve — the core "are we calibrated" check.
 *  Returns the fraction of adjacent band pairs where the rate does not decrease. */
export function calibrationMonotonicity(bins: CalibrationBin[]): number {
  const rates = bins
    .filter((b) => b.observedMaliciousRate !== null)
    .map((b) => b.observedMaliciousRate as number);
  if (rates.length < 2) return 1;
  let ok = 0;
  for (let i = 1; i < rates.length; i += 1) {
    if (rates[i] >= rates[i - 1] - 1e-9) ok += 1;
  }
  return ok / (rates.length - 1);
}

export interface LeadTimeStats {
  n: number;
  medianDays: number;
  p25: number;
  p75: number;
  meanDays: number;
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

/** Lead time over the oracle for indicators we flagged (score ≥ threshold) that
 *  were later confirmed malicious. Positive = we were early. */
export function leadTimeStats(labeled: LabeledOutcome[], flagThreshold = 200): LeadTimeStats {
  const days = labeled
    .filter(
      (l) =>
        l.outcome.disposition === "confirmed_malicious" &&
        l.verdict.score >= flagThreshold &&
        l.leadTimeDays !== undefined
    )
    .map((l) => l.leadTimeDays as number)
    .sort((a, b) => a - b);
  if (days.length === 0) return { n: 0, medianDays: 0, p25: 0, p75: 0, meanDays: 0 };
  return {
    n: days.length,
    medianDays: quantile(days, 0.5),
    p25: quantile(days, 0.25),
    p75: quantile(days, 0.75),
    meanDays: days.reduce((a, b) => a + b, 0) / days.length,
  };
}

/** Blind spots: LOW-bucket verdicts the oracle later confirmed malicious. These
 *  are exactly what analyst-triage feedback can never surface — and what the
 *  self-supervised loop uses to learn its own under-scoring. */
export function blindSpots(labeled: LabeledOutcome[], lowBucket: Bucket = "low"): LabeledOutcome[] {
  return labeled
    .filter(
      (l) => l.verdict.bucket === lowBucket && l.outcome.disposition === "confirmed_malicious"
    )
    .sort((a, b) => (b.leadTimeDays ?? 0) - (a.leadTimeDays ?? 0));
}

/** False positives: HIGH/CRITICAL verdicts the oracle later confirmed benign —
 *  the inverse of blind spots. E.g. a benign domain scored critical off a noisy
 *  internal alert while top-lists / RIOT confirm it's a known-good service. The
 *  loop uses these to learn its own OVER-scoring. */
export function falsePositives(labeled: LabeledOutcome[]): LabeledOutcome[] {
  const highBuckets = new Set<Bucket>(["high", "critical"]);
  return labeled
    .filter(
      (l) => highBuckets.has(l.verdict.bucket) && l.outcome.disposition === "confirmed_benign"
    )
    .sort((a, b) => b.verdict.score - a.verdict.score);
}

export interface LedgerSummary {
  verdicts: number;
  revealed: number;
  confirmedMalicious: number;
  confirmedBenign: number;
  unrevealed: number;
  /** Brier score against revealed labels (score/1000 as P(malicious)); lower is
   *  better. Only over revealed outcomes. */
  brier: number | null;
  blindSpotCount: number;
  falsePositiveCount: number;
  leadTime: LeadTimeStats;
  calibrationMonotonicity: number;
}

export function summarizeLedger(labeled: LabeledOutcome[]): LedgerSummary {
  const revealed = labeled.filter((l) => l.outcome.disposition !== "unrevealed");
  const confirmedMalicious = revealed.filter(
    (l) => l.outcome.disposition === "confirmed_malicious"
  ).length;
  const confirmedBenign = revealed.length - confirmedMalicious;
  const brier =
    revealed.length === 0
      ? null
      : revealed.reduce((acc, l) => {
          const p = Math.min(1, l.verdict.score / 1000);
          const y = l.outcome.disposition === "confirmed_malicious" ? 1 : 0;
          return acc + (p - y) ** 2;
        }, 0) / revealed.length;
  return {
    verdicts: labeled.length,
    revealed: revealed.length,
    confirmedMalicious,
    confirmedBenign,
    unrevealed: labeled.length - revealed.length,
    brier,
    blindSpotCount: blindSpots(labeled).length,
    falsePositiveCount: falsePositives(labeled).length,
    leadTime: leadTimeStats(labeled),
    calibrationMonotonicity: calibrationMonotonicity(calibrationCurve(labeled)),
  };
}
