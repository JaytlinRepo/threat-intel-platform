/**
 * Step 5 — turn the REAL labeled ledger into calibration. Replaces the synthetic
 * rubric with observed outcomes: of the verdicts the model put in each bucket,
 * how often did the held-out oracle confirm the expected direction? That per-
 * bucket observed reliability IS the real `MODEL_BUCKET_CALIBRATION`, and the
 * proposal is human-gated (never auto-applied).
 */

import type { Bucket } from "@/lib/types";
import type { LabeledOutcome } from "./ledger";

const THREAT_BUCKETS = new Set<Bucket>(["medium", "high", "critical"]);

/** Expected disposition for a bucket: low ⇒ benign, medium/high/critical ⇒ malicious. */
function expectedMalicious(bucket: Bucket): boolean {
  return THREAT_BUCKETS.has(bucket);
}

export interface BucketReliability {
  bucket: Bucket;
  revealed: number;
  correct: number;
  /** Observed fraction where the oracle matched the bucket's implied direction. */
  reliability: number | null;
}

/** Per-predicted-bucket observed reliability against REAL oracle labels. */
export function deriveBucketReliability(labeled: LabeledOutcome[]): BucketReliability[] {
  const buckets: Bucket[] = ["low", "medium", "high", "critical"];
  return buckets.map((bucket) => {
    const revealed = labeled.filter(
      (l) => l.verdict.bucket === bucket && l.outcome.disposition !== "unrevealed"
    );
    const correct = revealed.filter((l) => {
      const oracleMalicious = l.outcome.disposition === "confirmed_malicious";
      return oracleMalicious === expectedMalicious(bucket);
    }).length;
    return {
      bucket,
      revealed: revealed.length,
      correct,
      reliability: revealed.length === 0 ? null : correct / revealed.length,
    };
  });
}

export interface CalibrationProposal {
  /** Enough revealed labels per bucket to act on (min-sample gate met). */
  actionable: boolean;
  perBucket: BucketReliability[];
  /** Suggested MODEL_BUCKET_CALIBRATION, only for buckets with enough data. */
  proposedBucketCalibration: Partial<Record<Bucket, number>>;
  notes: string[];
}

/**
 * Human-gated calibration proposal. Emits suggested per-bucket reliability from
 * real outcomes when the min-sample gate is met — for review/approval, never
 * auto-applied (guards against thrash and small-sample noise).
 */
export function proposeCalibrationUpdate(
  labeled: LabeledOutcome[],
  options: { minSamplesPerBucket?: number } = {}
): CalibrationProposal {
  const minSamples = options.minSamplesPerBucket ?? 50;
  const perBucket = deriveBucketReliability(labeled);
  const proposedBucketCalibration: Partial<Record<Bucket, number>> = {};
  const notes: string[] = [];

  for (const b of perBucket) {
    if (b.revealed >= minSamples && b.reliability !== null) {
      // Clamp to a sane floor so one bad bucket can't zero out confidence.
      proposedBucketCalibration[b.bucket] = Math.max(0.5, Math.min(1, b.reliability));
    } else {
      notes.push(
        `${b.bucket}: only ${b.revealed} revealed labels (need ${minSamples}) — kept current value`
      );
    }
  }

  const actionable = Object.keys(proposedBucketCalibration).length > 0;
  if (!actionable) notes.unshift("Not enough revealed labels in any bucket yet — accumulate more.");
  return { actionable, perBucket, proposedBucketCalibration, notes };
}
