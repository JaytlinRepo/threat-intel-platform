/**
 * Step 6 — the SCORE arm of the self-supervised loop.
 *
 * `calibrate-from-ledger` closes the loop for CONFIDENCE (proposes
 * MODEL_BUCKET_CALIBRATION from observed per-bucket reliability). But the raw
 * SCORE — the threat number itself — had no feedback path: the ledger already
 * computes blind spots (LOW-bucket, oracle-confirmed-malicious) and false
 * positives (HIGH/CRITICAL, oracle-confirmed-benign), then only COUNTS them.
 *
 * This turns those signals into an actionable, human-gated proposal: which
 * indicator CLASSES the model systematically UNDER-scores (misses real threats)
 * or OVER-scores (flags benign), measured against real oracle truth. It never
 * changes weights — weights are validated offline against the corpus — it
 * surfaces WHERE to look and in which direction, so a targeted retune isn't
 * guesswork. This is exactly the signal that would have flagged the C2
 * under-scoring class (minority-VT IPs scored LOW that the oracle confirms bad).
 *
 * Privacy: consumes only the anonymized sample fields (type, score, bucket,
 * disposition) — the same cross-tenant surface `loadCalibrationSamplesAsLabeled`
 * exposes. No tenant id, value, or evidence.
 *
 * Pure + deterministic — operates on `LabeledOutcome[]`.
 */

import type { Bucket, IndicatorType } from "@/lib/types";
import type { LabeledOutcome } from "./ledger";

/** Buckets that represent a flagged (medium+) verdict — mirrors the bucket
 *  direction convention in calibrate-from-ledger. */
const FLAGGED_BUCKETS = new Set<Bucket>(["medium", "high", "critical"]);

function isFlagged(bucket: Bucket): boolean {
  return FLAGGED_BUCKETS.has(bucket);
}

/** A confirmed-malicious verdict scored LOW, or a confirmed-benign verdict
 *  scored medium+, beyond this share of a class → the class is miscalibrated. */
export const SCORE_BIAS_THRESHOLD = 0.25;

/** Minimum revealed labels of a disposition in a segment before we'll call it. */
export const MIN_REVEALED_PER_DISPOSITION = 30;

export type ScoreBiasDirection =
  | "under_scoring"
  | "over_scoring"
  | "calibrated"
  | "insufficient_data";

export interface ScoreBiasSegment {
  /** "all" for the whole population, or a specific indicator type. */
  segment: "all" | IndicatorType;
  revealedMalicious: number;
  revealedBenign: number;
  /** Of confirmed-malicious, the share scored medium+ (detection / recall). */
  maliciousRecall: number | null;
  /** Of confirmed-benign, the share scored low (specificity). */
  benignSpecificity: number | null;
  /** Confirmed-malicious scored LOW — the blind-spot rate (1 − recall). */
  blindSpotRate: number | null;
  /** Confirmed-benign scored medium+ — the false-positive rate (1 − specificity). */
  falsePositiveRate: number | null;
  medianScoreMalicious: number | null;
  medianScoreBenign: number | null;
  direction: ScoreBiasDirection;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function classify(
  revealedMalicious: number,
  revealedBenign: number,
  blindSpotRate: number | null,
  falsePositiveRate: number | null,
  minRevealedPerDisposition: number
): ScoreBiasDirection {
  const haveMal = revealedMalicious >= minRevealedPerDisposition;
  const haveBen = revealedBenign >= minRevealedPerDisposition;
  if (!haveMal && !haveBen) return "insufficient_data";

  const under = haveMal && blindSpotRate !== null && blindSpotRate > SCORE_BIAS_THRESHOLD;
  const over = haveBen && falsePositiveRate !== null && falsePositiveRate > SCORE_BIAS_THRESHOLD;

  if (under && over) {
    // Both directions exceed threshold — report the more severe one so the
    // finding points at a single, actionable lever.
    return (blindSpotRate as number) >= (falsePositiveRate as number)
      ? "under_scoring"
      : "over_scoring";
  }
  if (under) return "under_scoring";
  if (over) return "over_scoring";
  return "calibrated";
}

function segmentBias(
  segment: "all" | IndicatorType,
  labeled: LabeledOutcome[],
  minRevealedPerDisposition: number
): ScoreBiasSegment {
  const malicious = labeled.filter((l) => l.outcome.disposition === "confirmed_malicious");
  const benign = labeled.filter((l) => l.outcome.disposition === "confirmed_benign");

  const maliciousDetected = malicious.filter((l) => isFlagged(l.verdict.bucket)).length;
  const benignCleared = benign.filter((l) => !isFlagged(l.verdict.bucket)).length;

  const maliciousRecall = malicious.length === 0 ? null : maliciousDetected / malicious.length;
  const benignSpecificity = benign.length === 0 ? null : benignCleared / benign.length;
  const blindSpotRate = maliciousRecall === null ? null : 1 - maliciousRecall;
  const falsePositiveRate = benignSpecificity === null ? null : 1 - benignSpecificity;

  return {
    segment,
    revealedMalicious: malicious.length,
    revealedBenign: benign.length,
    maliciousRecall,
    benignSpecificity,
    blindSpotRate,
    falsePositiveRate,
    medianScoreMalicious: median(malicious.map((l) => l.verdict.score)),
    medianScoreBenign: median(benign.map((l) => l.verdict.score)),
    direction: classify(
      malicious.length,
      benign.length,
      blindSpotRate,
      falsePositiveRate,
      minRevealedPerDisposition
    ),
  };
}

/** Per-class score bias against real oracle labels: overall + one row per
 *  indicator type present in the revealed sample. */
export function deriveScoreBias(
  labeled: LabeledOutcome[],
  options: { minRevealedPerDisposition?: number } = {}
): ScoreBiasSegment[] {
  const revealed = labeled.filter((l) => l.outcome.disposition !== "unrevealed");
  const types = [...new Set(revealed.map((l) => l.verdict.type))].sort();
  const minRevealed =
    options.minRevealedPerDisposition ?? MIN_REVEALED_PER_DISPOSITION;
  return [
    segmentBias("all", revealed, minRevealed),
    ...types.map((type) =>
      segmentBias(
        type,
        revealed.filter((l) => l.verdict.type === type),
        minRevealed
      )
    ),
  ];
}

export interface ScoreCalibrationFinding {
  segment: "all" | IndicatorType;
  direction: "under_scoring" | "over_scoring";
  /** Excess miscalibration rate over threshold (0..1) — how bad, for ranking. */
  severity: number;
  revealedMalicious: number;
  revealedBenign: number;
  message: string;
}

export interface ScoreCalibrationProposal {
  /** At least one class shows systematic score bias with enough data to act on. */
  actionable: boolean;
  segments: ScoreBiasSegment[];
  /** Miscalibrated classes, most severe first. */
  findings: ScoreCalibrationFinding[];
  notes: string[];
}

function pct(x: number): string {
  return `${Math.round(x * 100)}%`;
}

/**
 * Human-gated score-calibration proposal. Emits a directional finding per class
 * that systematically misses (under) or over-flags (over) against oracle truth,
 * once the per-disposition min-sample gate is met. Never proposes a weight — it
 * says WHERE and WHICH WAY; the actual retune runs offline against the corpus
 * and is reviewed by a human.
 */
export function proposeScoreCalibration(
  labeled: LabeledOutcome[],
  options: { minRevealedPerDisposition?: number } = {}
): ScoreCalibrationProposal {
  const minRevealed = options.minRevealedPerDisposition ?? MIN_REVEALED_PER_DISPOSITION;
  const segments = deriveScoreBias(labeled, {
    minRevealedPerDisposition: minRevealed,
  });
  const findings: ScoreCalibrationFinding[] = [];
  const notes: string[] = [];

  for (const seg of segments) {
    // Only fire on TYPE segments plus "all"; skip segments without enough data.
    if (seg.direction === "under_scoring" && (seg.blindSpotRate ?? 0) > SCORE_BIAS_THRESHOLD) {
      if (seg.revealedMalicious < minRevealed) continue;
      const rate = seg.blindSpotRate as number;
      findings.push({
        segment: seg.segment,
        direction: "under_scoring",
        severity: rate - SCORE_BIAS_THRESHOLD,
        revealedMalicious: seg.revealedMalicious,
        revealedBenign: seg.revealedBenign,
        message:
          `${seg.segment}: ${pct(rate)} of ${seg.revealedMalicious} oracle-confirmed-malicious ` +
          `landed in LOW (median score ${seg.medianScoreMalicious ?? "?"}). The model UNDER-scores ` +
          `this class — review its scoring weights / corroboration and re-validate on the corpus.`,
      });
    } else if (
      seg.direction === "over_scoring" &&
      (seg.falsePositiveRate ?? 0) > SCORE_BIAS_THRESHOLD
    ) {
      if (seg.revealedBenign < minRevealed) continue;
      const rate = seg.falsePositiveRate as number;
      findings.push({
        segment: seg.segment,
        direction: "over_scoring",
        severity: rate - SCORE_BIAS_THRESHOLD,
        revealedMalicious: seg.revealedMalicious,
        revealedBenign: seg.revealedBenign,
        message:
          `${seg.segment}: ${pct(rate)} of ${seg.revealedBenign} oracle-confirmed-benign ` +
          `landed in MEDIUM+ (median score ${seg.medianScoreBenign ?? "?"}). The model OVER-scores ` +
          `this class — review its scoring weights and re-validate on the corpus.`,
      });
    }
  }

  findings.sort((a, b) => b.severity - a.severity);

  if (findings.length === 0) {
    const anyData = segments.some((s) => s.direction !== "insufficient_data");
    notes.push(
      anyData
        ? "No systematic score bias detected above threshold — scoring tracks oracle truth."
        : "Not enough revealed labels per class yet — accumulate more."
    );
  }

  return { actionable: findings.length > 0, segments, findings, notes };
}
