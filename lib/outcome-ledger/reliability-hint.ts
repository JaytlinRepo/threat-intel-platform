/**
 * Analyst-facing payoff from the outcome-ledger flywheel: when enough anonymized
 * ModelCalibrationSample rows exist for a bucket, tell the truth about how often
 * that bucket's implied direction matched the held-out oracle later.
 */

import type { Bucket } from "@/lib/types";
import { deriveBucketReliability } from "./calibrate-from-ledger";
import type { LabeledOutcome } from "./ledger";

const BUCKET_LABEL: Record<Bucket, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  critical: "Critical",
  benign: "Benign",
  unknown: "Unknown",
};

export interface BucketReliabilityHint {
  bucket: Bucket;
  reliability: number;
  revealed: number;
  line: string;
}

const DEFAULT_MIN_SAMPLES = 20;

/**
 * Pure formatter — null until the min-sample gate is met for this bucket.
 * Uses deriveBucketReliability (oracle direction match rate).
 */
export function formatBucketReliabilityHint(
  bucket: Bucket,
  labeled: LabeledOutcome[],
  options: { minSamples?: number } = {}
): BucketReliabilityHint | null {
  const minSamples = options.minSamples ?? DEFAULT_MIN_SAMPLES;
  if (bucket === "benign" || bucket === "unknown") return null;

  const row = deriveBucketReliability(labeled).find((entry) => entry.bucket === bucket);
  if (!row || row.reliability === null || row.revealed < minSamples) return null;

  const pct = Math.round(row.reliability * 100);
  const label = BUCKET_LABEL[bucket] ?? bucket;
  return {
    bucket,
    reliability: row.reliability,
    revealed: row.revealed,
    line: `When we score ${label}, oracle later agrees ${pct}% of the time (${row.revealed} labeled).`,
  };
}
