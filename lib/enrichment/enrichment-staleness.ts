// View-driven enrichment — refresh vendor data when an analyst opens a stale
// indicator. New IOCs from feed/SIEM ingest are also queued for background
// enrichment (see pending-indicator-enrichment cron + INGEST_AUTO_ENRICH).

import { vendorIndicatorEvidence } from "./stored-vendor-data";
import type { Evidence, Source } from "../types";
import type { EnrichmentResult } from "./types";

const DEFAULT_STALE_DAYS = 7;

export function enrichmentAutoRefreshDays(): number {
  const raw = process.env.ENRICHMENT_AUTO_REFRESH_DAYS?.trim();
  const n = raw ? Number(raw) : DEFAULT_STALE_DAYS;
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_STALE_DAYS;
}

export function enrichmentStaleAfterMs(): number {
  return enrichmentAutoRefreshDays() * 24 * 60 * 60 * 1000;
}

/** True when enrichment data is missing or older than the auto-refresh window. */
export function isEnrichmentDataStale(
  lastAt: string | Date | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!lastAt) return true;
  const ms = typeof lastAt === "string" ? Date.parse(lastAt) : lastAt.getTime();
  if (Number.isNaN(ms)) return true;
  return nowMs - ms >= enrichmentStaleAfterMs();
}

/** Latest vendor enrichment timestamp on the indicator evidence trail. */
export function latestStoredVendorEnrichmentAt(
  indicatorId: string,
  evidence: Evidence[],
  sources: Record<string, Source> = {}
): string | undefined {
  let latest: number | undefined;
  for (const row of vendorIndicatorEvidence(indicatorId, evidence, sources)) {
    const ms = Date.parse(row.assertedAt);
    if (Number.isNaN(ms)) continue;
    if (latest === undefined || ms > latest) latest = ms;
  }
  return latest !== undefined ? new Date(latest).toISOString() : undefined;
}

/** Skip auto-enrich on open when tenant evidence already has fresh vendor data. */
export function shouldSkipAutoEnrichment(
  indicatorId: string,
  evidence: Evidence[],
  nowMs?: number,
  sources: Record<string, Source> = {}
): boolean {
  const lastAt = latestStoredVendorEnrichmentAt(indicatorId, evidence, sources);
  if (!lastAt) return false;
  return !isEnrichmentDataStale(lastAt, nowMs);
}

/** Newest library fetch time across sources that returned vendor data. */
export function latestVendorLibraryFetchedAt(result: EnrichmentResult): string | undefined {
  let latest: number | undefined;
  for (const source of result.sources) {
    if (!source.libraryFetchedAt) continue;
    const ms = Date.parse(source.libraryFetchedAt);
    if (Number.isNaN(ms)) continue;
    if (latest === undefined || ms > latest) latest = ms;
  }
  return latest !== undefined ? new Date(latest).toISOString() : undefined;
}

export function isVendorLibraryEnrichmentStale(
  result: EnrichmentResult,
  nowMs?: number
): boolean {
  return isEnrichmentDataStale(latestVendorLibraryFetchedAt(result), nowMs);
}
