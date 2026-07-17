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

export interface CalibrationSampleInput {
  indicatorType: string;
  scoredAt: Date;
  score: number;
  bucket: string;
  confidence: number;
  disposition: "confirmed_malicious" | "confirmed_benign";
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
 */
export async function loadCalibrationSamplesAsLabeled(limit = 200000): Promise<LabeledOutcome[]> {
  const rows = await prisma.modelCalibrationSample.findMany({ take: limit });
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
