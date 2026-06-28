import type { Evidence } from "../types";
import { PLATFORM_SOURCE_IDS } from "./sources";

/** Evidence materialized from global platform corpora (NVD / KEV / EPSS). */
export function isPlatformMaterializedEvidence(evidence: Evidence): boolean {
  return evidence.chainOfCustody.some((entry) => entry.action === "platform_materialized");
}

export function isPlatformFeedSourceId(sourceId: string): boolean {
  return (
    sourceId === PLATFORM_SOURCE_IDS.nvd ||
    sourceId === PLATFORM_SOURCE_IDS.cisaKev ||
    sourceId === PLATFORM_SOURCE_IDS.epss
  );
}
