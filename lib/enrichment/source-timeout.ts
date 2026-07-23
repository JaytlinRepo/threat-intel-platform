/**
 * Per-vendor enrichment wait caps. One hung API must not stall the whole lookup;
 * OTX's `/general` is intermittently slow on pulse-heavy IOCs, so it gets a
 * longer default and room for one in-adapter retry.
 */

import type { IntegrationKind } from "@/lib/types";

const DEFAULT_SOURCE_TIMEOUT_MS = 12_000;
/** AlienVault OTX — enough for one ~9s attempt + short retry before the outer cap. */
const DEFAULT_OTX_SOURCE_TIMEOUT_MS = 20_000;

function parseTimeoutMs(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/** Global default (ENRICHMENT_SOURCE_TIMEOUT_MS), used when no per-kind override. */
export function defaultEnrichmentSourceTimeoutMs(): number {
  return parseTimeoutMs(process.env.ENRICHMENT_SOURCE_TIMEOUT_MS, DEFAULT_SOURCE_TIMEOUT_MS);
}

/** Wait budget for one vendor enrichment call (including in-adapter retries). */
export function enrichmentSourceTimeoutMs(kind: IntegrationKind): number {
  if (kind === "alienvault_otx") {
    return parseTimeoutMs(
      process.env.ENRICHMENT_SOURCE_TIMEOUT_MS_ALIENVAULT_OTX,
      Math.max(defaultEnrichmentSourceTimeoutMs(), DEFAULT_OTX_SOURCE_TIMEOUT_MS)
    );
  }
  return defaultEnrichmentSourceTimeoutMs();
}
