"use server";

import { loadCalibrationSamplesAsLabeled } from "@/lib/outcome-ledger/calibration-samples";
import {
  formatBucketReliabilityHint,
  type BucketReliabilityHint,
} from "@/lib/outcome-ledger/reliability-hint";
import { isPersistenceEnabled } from "@/lib/persistence/config";
import type { Bucket } from "@/lib/types";

/**
 * Read anonymized global calibration samples for the Move 2 payoff line.
 * No tenant context required — ModelCalibrationSample has no RLS.
 */
export async function ideBucketReliabilityHintAction(
  bucket: Bucket
): Promise<BucketReliabilityHint | null> {
  if (!isPersistenceEnabled()) return null;
  try {
    const labeled = await loadCalibrationSamplesAsLabeled(50_000);
    return formatBucketReliabilityHint(bucket, labeled);
  } catch {
    return null;
  }
}
