import { prisma } from "@/lib/db/client";
import type { NormalizedClaim } from "@/lib/connectors/types";
import { refangIndicatorValue } from "@/lib/indicator-normalize";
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
  if (row.expiresAt.getTime() <= Date.now()) {
    await prisma.vendorEnrichmentCache
      .delete({ where: { id: row.id } })
      .catch(() => undefined);
    return null;
  }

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

/** Prefix search over non-expired vendor enrichment cache rows (shared library). */
export async function searchVendorEnrichmentIndicatorsByPrefix(opts: {
  prefix: string;
  limit: number;
}): Promise<Array<{ indicatorType: IndicatorType; indicatorValue: string }>> {
  const prefix = refangIndicatorValue(opts.prefix).trim().toLowerCase();
  if (!prefix) return [];

  const now = new Date();
  const rows = await prisma.vendorEnrichmentCache.findMany({
    where: {
      expiresAt: { gt: now },
      indicatorValue: { contains: prefix, mode: "insensitive" },
    },
    select: { indicatorType: true, indicatorValue: true, fetchedAt: true },
    orderBy: { fetchedAt: "desc" },
    take: Math.max(opts.limit * 6, opts.limit),
  });

  const seen = new Set<string>();
  const out: Array<{ indicatorType: IndicatorType; indicatorValue: string }> = [];
  for (const row of rows) {
    const key = `${row.indicatorType}:${row.indicatorValue}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      indicatorType: row.indicatorType as IndicatorType,
      indicatorValue: row.indicatorValue,
    });
    if (out.length >= opts.limit) break;
  }
  return out;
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
