/**
 * Anonymized model-calibration samples — the ONLY legitimate cross-tenant surface
 * of the outcome-ledger flywheel. Each sample carries just the scoring outcome
 * (type, score, bucket, confidence, disposition, lead time) with NO tenantId,
 * indicator value, indicator id, or evidence — so aggregating it across tenants
 * leaks nothing tenant-identifying.
 *
 * Written by the per-tenant oracle-join at reveal time (via the raw client, since
 * the table has no RLS); read by the weekly calibration-proposal job.
 */

import { prisma } from "@/lib/db/client";
import type { Bucket, IndicatorType } from "@/lib/types";
import type { ScoringParams } from "@/lib/scoring-params";
import type { LabeledOutcome, OutcomeDisposition } from "./ledger";

export type CalibrationLabelSource = "oracle" | "analyst";

export interface CalibrationSampleInput {
  indicatorType: string;
  scoredAt: Date;
  score: number;
  bucket: string;
  confidence: number;
  disposition: "confirmed_malicious" | "confirmed_benign";
  /** Epistemic provenance — "oracle" (held-out authority feed reveal) or
   *  "analyst" (a human recorded a disposition). The two classes stay separable
   *  so an analyst label never masquerades as an objective delayed-truth reveal. */
  labelSource: CalibrationLabelSource;
  leadTimeDays: number | null;
  revealedAt: Date | null;
}

/** Persist anonymized samples (best-effort analytics; not tenant-scoped). */
export async function recordCalibrationSamples(samples: CalibrationSampleInput[]): Promise<void> {
  if (samples.length === 0) return;
  await prisma.modelCalibrationSample.createMany({ data: samples });
}

const EMPTY_PARAMS = {} as ScoringParams;

/**
 * Load the anonymized samples shaped as `LabeledOutcome[]` for the metrics /
 * calibration functions, which consume only score, bucket, scoredAt, confidence,
 * type, disposition and leadTimeDays. The synthesized `indicatorId`/`value` are
 * non-identifying placeholders (the sample's own row id / empty).
 *
 * Provenance-scoped: defaults to `labelSource="oracle"` so the calibration jobs
 * keep consuming ONLY held-out delayed-truth reveals — analyst-recorded labels
 * are captured in the same table but never silently enter global calibration.
 * Pass `"analyst"` (or a broader filter) to opt into the human-labeled stream.
 */
export async function loadCalibrationSamplesAsLabeled(
  limit = 200000,
  labelSource: CalibrationLabelSource = "oracle"
): Promise<LabeledOutcome[]> {
  const rows = await prisma.modelCalibrationSample.findMany({
    where: { labelSource },
    take: limit,
  });
  return rows.map((row) => ({
    verdict: {
      tenantId: "",
      indicatorId: row.id,
      value: "",
      type: row.indicatorType as IndicatorType,
      scoredAt: row.scoredAt.toISOString(),
      score: row.score,
      bucket: row.bucket as Bucket,
      confidence: row.confidence,
      sourceCount: 0,
      pinnedParams: EMPTY_PARAMS,
    },
    outcome: {
      indicatorId: row.id,
      disposition: row.disposition as OutcomeDisposition,
      revealedAt: row.revealedAt?.toISOString(),
      revealingSources: [],
    },
    leadTimeDays: row.leadTimeDays ?? undefined,
  }));
}
