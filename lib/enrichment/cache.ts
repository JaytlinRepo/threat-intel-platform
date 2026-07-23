// Vendor enrichment library — Postgres (Azure Database for PostgreSQL in prod).
// Platform-wide public store of external vendor API pulls. Tenant-private data never enters here.

import type { NormalizedClaim } from "../connectors/types";
import { isDatabaseConfigured } from "@/lib/db/config";
import {
  getVendorEnrichmentCache,
  getVendorEnrichmentCacheStale,
  upsertVendorEnrichmentCache,
  type VendorEnrichmentCacheHit,
} from "@/lib/persistence/repositories/vendor-cache";
import type { IndicatorType, IntegrationKind } from "../types";
import { vendorEnrichmentCacheKey } from "./vendor-cache-keys";
import { coalesceInFlight, inFlightCoalesceKey } from "./in-flight-coalesce";
import { normalizeIndicatorValue } from "../indicator-normalize";
import {
  readStagingVendorCache,
  readStagingVendorCacheStale,
  writeStagingVendorCache,
} from "./staging-cache";

const DEFAULT_SUCCESS_TTL_HOURS = 168; // 7 days
const DEFAULT_EMPTY_TTL_HOURS = 6;

export function isVendorEnrichmentCacheEnabled(): boolean {
  if (process.env.VENDOR_ENRICHMENT_CACHE === "0") return false;
  return isDatabaseConfigured();
}

/** weekly (default) — stage in memory, flush to Postgres on cron; immediate — legacy per-pull upsert. */
export function isWeeklyVendorCacheWriteMode(): boolean {
  const mode = process.env.VENDOR_ENRICHMENT_CACHE_WRITE_MODE?.trim().toLowerCase();
  if (mode === "immediate") return false;
  if (mode === "weekly") return true;
  return true;
}

function ttlHoursForResult(claims: NormalizedClaim[]): number {
  const emptyHours = Number(process.env.VENDOR_CACHE_EMPTY_TTL_HOURS ?? DEFAULT_EMPTY_TTL_HOURS);
  const successHours = Number(process.env.VENDOR_CACHE_TTL_HOURS ?? DEFAULT_SUCCESS_TTL_HOURS);
  return claims.length > 0 ? successHours : emptyHours;
}

export function vendorCacheExpiresAt(claims: NormalizedClaim[]): Date {
  const hours = ttlHoursForResult(claims);
  return new Date(Date.now() + hours * 60 * 60 * 1000);
}

export async function readVendorEnrichmentCache(input: {
  kind: IntegrationKind;
  indicatorType: IndicatorType;
  indicatorValue: string;
  pullConfig: Record<string, unknown>;
}): Promise<VendorEnrichmentCacheHit | null> {
  if (!isVendorEnrichmentCacheEnabled()) return null;
  const indicatorValue = normalizeIndicatorValue(input.indicatorType, input.indicatorValue);
  const cacheKey = vendorEnrichmentCacheKey(input.kind, input.pullConfig);

  if (isWeeklyVendorCacheWriteMode()) {
    const staged = readStagingVendorCache({
      kind: input.kind,
      indicatorType: input.indicatorType,
      indicatorValue,
      cacheKey,
    });
    if (staged) return staged;
  }

  return getVendorEnrichmentCache(
    input.kind,
    input.indicatorType,
    indicatorValue,
    cacheKey
  );
}

/** Expired-or-fresh library row — last-known-good when live OTX (etc.) times out. */
export async function readVendorEnrichmentCacheStale(input: {
  kind: IntegrationKind;
  indicatorType: IndicatorType;
  indicatorValue: string;
  pullConfig: Record<string, unknown>;
}): Promise<VendorEnrichmentCacheHit | null> {
  if (!isVendorEnrichmentCacheEnabled()) return null;
  const indicatorValue = normalizeIndicatorValue(input.indicatorType, input.indicatorValue);
  const cacheKey = vendorEnrichmentCacheKey(input.kind, input.pullConfig);

  if (isWeeklyVendorCacheWriteMode()) {
    const staged = readStagingVendorCacheStale({
      kind: input.kind,
      indicatorType: input.indicatorType,
      indicatorValue,
      cacheKey,
    });
    if (staged) return staged;
  }

  return getVendorEnrichmentCacheStale(
    input.kind,
    input.indicatorType,
    indicatorValue,
    cacheKey
  );
}

export async function writeVendorEnrichmentCache(input: {
  lastFetchedByTenantId?: string;
  kind: IntegrationKind;
  indicatorType: IndicatorType;
  indicatorValue: string;
  pullConfig: Record<string, unknown>;
  claims: NormalizedClaim[];
  quotaUsedPct?: number;
}): Promise<void> {
  if (!isVendorEnrichmentCacheEnabled()) return;
  const indicatorValue = normalizeIndicatorValue(input.indicatorType, input.indicatorValue);
  const cacheKey = vendorEnrichmentCacheKey(input.kind, input.pullConfig);
  const expiresAt = vendorCacheExpiresAt(input.claims);

  if (isWeeklyVendorCacheWriteMode()) {
    writeStagingVendorCache({
      kind: input.kind,
      indicatorType: input.indicatorType,
      indicatorValue,
      cacheKey,
      claims: input.claims,
      quotaUsedPct: input.quotaUsedPct,
      expiresAt,
      lastFetchedByTenantId: input.lastFetchedByTenantId,
    });
    return;
  }

  await upsertVendorEnrichmentCache({
    kind: input.kind,
    indicatorType: input.indicatorType,
    indicatorValue,
    cacheKey,
    claims: input.claims,
    quotaUsedPct: input.quotaUsedPct,
    expiresAt,
    lastFetchedByTenantId: input.lastFetchedByTenantId,
  });
}

export interface VendorCacheFetchResult {
  claims: NormalizedClaim[];
  quotaUsedPct?: number;
  fromCache: boolean;
  fetchedAt?: Date;
}

/**
 * Rolls up one or more `withVendorEnrichmentCache` calls within a single
 * adapter `pull()` into the `fromCache` / `libraryFetchedAt` fields on
 * `AdapterResult` — true only when every call in the pull was a cache hit, so
 * a mixed pull (one target cached, another live) is correctly reported as a
 * live call for budget-accounting purposes.
 */
export function createVendorCacheStatusTracker(): {
  record: (hit: Pick<VendorCacheFetchResult, "fromCache" | "fetchedAt">) => void;
  result: () => { fromCache?: boolean; libraryFetchedAt?: string };
} {
  let sawAny = false;
  let allFromCache = true;
  let latestFetchedAtMs: number | undefined;

  return {
    record(hit) {
      sawAny = true;
      if (!hit.fromCache) {
        allFromCache = false;
        return;
      }
      if (hit.fetchedAt) {
        const t = hit.fetchedAt.getTime();
        if (latestFetchedAtMs === undefined || t > latestFetchedAtMs) latestFetchedAtMs = t;
      }
    },
    result() {
      if (!sawAny || !allFromCache) return {};
      return {
        fromCache: true,
        ...(latestFetchedAtMs !== undefined
          ? { libraryFetchedAt: new Date(latestFetchedAtMs).toISOString() }
          : {}),
      };
    },
  };
}

/** Read shared cache before calling a vendor; write back after a live pull. */
export async function withVendorEnrichmentCache(input: {
  lastFetchedByTenantId?: string;
  kind: IntegrationKind;
  indicatorType: IndicatorType;
  indicatorValue: string;
  pullConfig: Record<string, unknown>;
  bypassCache?: boolean;
  fetch: () => Promise<{ claims: NormalizedClaim[]; quotaUsedPct?: number }>;
}): Promise<VendorCacheFetchResult> {
  const indicatorValue = normalizeIndicatorValue(input.indicatorType, input.indicatorValue);
  const bypassCache =
    input.bypassCache ?? process.env.VENDOR_ENRICHMENT_CACHE_BYPASS === "1";

  if (!bypassCache && isVendorEnrichmentCacheEnabled()) {
    const cached = await readVendorEnrichmentCache({
      kind: input.kind,
      indicatorType: input.indicatorType,
      indicatorValue,
      pullConfig: input.pullConfig,
    });
    if (cached) {
      return {
        claims: cached.claims,
        quotaUsedPct: cached.quotaUsedPct,
        fromCache: true,
        fetchedAt: cached.fetchedAt,
      };
    }
  }

  const cacheKey = vendorEnrichmentCacheKey(input.kind, input.pullConfig);
  const coalesceKey = inFlightCoalesceKey({
    kind: input.kind,
    indicatorType: input.indicatorType,
    indicatorValue,
    cacheKey,
    bypassCache,
  });

  return coalesceInFlight(coalesceKey, async () => {
    const result = await input.fetch();

    if (isVendorEnrichmentCacheEnabled()) {
      await writeVendorEnrichmentCache({
        lastFetchedByTenantId: input.lastFetchedByTenantId,
        kind: input.kind,
        indicatorType: input.indicatorType,
        indicatorValue,
        pullConfig: input.pullConfig,
        claims: result.claims,
        quotaUsedPct: result.quotaUsedPct,
      });
    }

    return { ...result, fromCache: false };
  });
}
