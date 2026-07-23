import { prisma } from "@/lib/db/client";
import type { NormalizedClaim } from "@/lib/connectors/types";
import { normalizeIndicatorValue } from "@/lib/enrichment/vendor-cache-normalize";
import {
  groupVendorCacheRowsForRefresh,
  type VendorCacheRefreshCandidate,
} from "@/lib/jobs/schedule";
import type { IndicatorType, IntegrationKind } from "@/lib/types";

export interface VendorEnrichmentCacheHit {
  claims: NormalizedClaim[];
  quotaUsedPct?: number;
  fetchedAt: Date;
  fromCache: true;
}

export interface VendorEnrichmentCacheWrite {
  kind: IntegrationKind;
  indicatorType: IndicatorType;
  indicatorValue: string;
  cacheKey: string;
  claims: NormalizedClaim[];
  quotaUsedPct?: number;
  expiresAt: Date;
  /** Audit only — who last refreshed this shared entry. */
  lastFetchedByTenantId?: string;
}

export async function getVendorEnrichmentCache(
  kind: IntegrationKind,
  indicatorType: IndicatorType,
  indicatorValue: string,
  cacheKey: string
): Promise<VendorEnrichmentCacheHit | null> {
  const normalized = normalizeIndicatorValue(indicatorType, indicatorValue);
  const row = await prisma.vendorEnrichmentCache.findUnique({
    where: {
      kind_indicatorType_indicatorValue_cacheKey: {
        kind,
        indicatorType,
        indicatorValue: normalized,
        cacheKey,
      },
    },
  });

  if (!row) return null;
  // Soft-expire only — keep the row so getVendorEnrichmentCacheStale can still
  // serve last-known-good claims when a live vendor pull times out.
  if (row.expiresAt.getTime() <= Date.now()) return null;

  return {
    claims: row.claims as unknown as NormalizedClaim[],
    quotaUsedPct: row.quotaUsedPct ?? undefined,
    fetchedAt: row.fetchedAt,
    fromCache: true,
  };
}

/**
 * Library hit even when TTL has expired — last-known-good for flaky vendors
 * (OTX) when the live pull times out. Does not delete the expired row.
 */
export async function getVendorEnrichmentCacheStale(
  kind: IntegrationKind,
  indicatorType: IndicatorType,
  indicatorValue: string,
  cacheKey: string
): Promise<VendorEnrichmentCacheHit | null> {
  const normalized = normalizeIndicatorValue(indicatorType, indicatorValue);
  const row = await prisma.vendorEnrichmentCache.findUnique({
    where: {
      kind_indicatorType_indicatorValue_cacheKey: {
        kind,
        indicatorType,
        indicatorValue: normalized,
        cacheKey,
      },
    },
  });
  if (!row) return null;
  return {
    claims: row.claims as unknown as NormalizedClaim[],
    quotaUsedPct: row.quotaUsedPct ?? undefined,
    fetchedAt: row.fetchedAt,
    fromCache: true,
  };
}

/** Indicators with cache entries expiring within the refresh window (or already expired). */
export async function listVendorCacheIndicatorsDueForRefresh(opts: {
  withinHours: number;
  limit: number;
}): Promise<VendorCacheRefreshCandidate[]> {
  const cutoff = new Date(Date.now() + opts.withinHours * 60 * 60 * 1000);
  const rows = await prisma.vendorEnrichmentCache.findMany({
    where: { expiresAt: { lte: cutoff } },
    select: { indicatorType: true, indicatorValue: true, expiresAt: true },
    orderBy: { expiresAt: "asc" },
    take: Math.max(opts.limit * 8, opts.limit),
  });
  return groupVendorCacheRowsForRefresh(rows, opts.limit);
}

export async function upsertVendorEnrichmentCache(
  input: VendorEnrichmentCacheWrite
): Promise<void> {
  const indicatorValue = normalizeIndicatorValue(input.indicatorType, input.indicatorValue);
  await prisma.vendorEnrichmentCache.upsert({
    where: {
      kind_indicatorType_indicatorValue_cacheKey: {
        kind: input.kind,
        indicatorType: input.indicatorType,
        indicatorValue,
        cacheKey: input.cacheKey,
      },
    },
    create: {
      kind: input.kind,
      indicatorType: input.indicatorType,
      indicatorValue,
      cacheKey: input.cacheKey,
      claims: input.claims as object[],
      quotaUsedPct: input.quotaUsedPct,
      expiresAt: input.expiresAt,
      lastFetchedByTenantId: input.lastFetchedByTenantId ?? null,
    },
    update: {
      claims: input.claims as object[],
      quotaUsedPct: input.quotaUsedPct,
      fetchedAt: new Date(),
      expiresAt: input.expiresAt,
      lastFetchedByTenantId: input.lastFetchedByTenantId ?? null,
    },
  });
}
