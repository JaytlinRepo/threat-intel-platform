/**
 * Gates for post-ingest auto-enrichment: skip recently enriched and
 * low-severity indicators so API spend goes to medium+ / stale IOCs.
 */

import { shouldSkipAutoEnrichment } from "@/lib/enrichment/enrichment-staleness";
import { bucketFromScore } from "@/lib/scoring";
import type { Evidence, Source } from "@/lib/types";

export type IngestAutoEnrichSkipReason = "recently_enriched" | "low_severity";

export function isLowSeverityForIngestEnrich(score: number): boolean {
  return bucketFromScore(score) === "low";
}

/** Whether the pending-enrich worker should drop this indicator without a vendor pull. */
export function shouldSkipIngestAutoEnrich(input: {
  indicatorId: string;
  evidence: Evidence[];
  sources: Record<string, Source>;
  score: number;
  nowMs?: number;
  /** Analyst bulk/report submit always enriches — do not apply low-severity skip. */
  reason?: string;
}): { skip: true; reason: IngestAutoEnrichSkipReason } | { skip: false } {
  if (
    shouldSkipAutoEnrichment(
      input.indicatorId,
      input.evidence,
      input.nowMs,
      input.sources
    )
  ) {
    return { skip: true, reason: "recently_enriched" };
  }
  const skipLowSeverity = input.reason !== "bulk_submit";
  if (skipLowSeverity && isLowSeverityForIngestEnrich(input.score)) {
    return { skip: true, reason: "low_severity" };
  }
  return { skip: false };
}
