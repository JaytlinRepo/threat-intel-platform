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

// Per-kind long-lived success TTL. Sandbox-detonation evidence is a property of the
// file bytes: immutable, context-free, and cross-tenant-safe — the same hash
// detonates the same way forever. So its report is cacheable for MONTHS, not the
// 7-day vendor default (a re-detonation is wasted compute and a wasted API call).
// Overridable per-kind via VENDOR_CACHE_TTL_HOURS_<KIND> without disturbing the
// global default the volatile vendors use.
const DETONATION_SUCCESS_TTL_HOURS = 24 * 90; // 90 days
const KIND_SUCCESS_TTL_HOURS: Partial<Record<IntegrationKind, number>> = {
  hatching_triage: DETONATION_SUCCESS_TTL_HOURS,
};

// Per-IOC-type success TTL. Freshness need is a property of what the indicator IS,
// not which vendor answered: a file hash's behavior is immutable (30d), while an IP
// or domain can be reassigned or fast-fluxed within hours, so a week-old verdict on
// one is a wrong verdict (24h). A flat TTL over-caches the volatile and under-caches
// the immutable. Types absent from this table fall through to the global default
// (email → 7d). Overridable per-type via VENDOR_CACHE_TTL_HOURS_TYPE_<TYPE> without
// disturbing the global default. A per-kind override (immutable evidence like a
// sandbox detonation) still wins over this — it's a stronger immutability claim.
const HASH_SUCCESS_TTL_HOURS = 24 * 30; // 30 days — file behavior is immutable
const VOLATILE_SUCCESS_TTL_HOURS = 24; // IP / domain / URL — reassignment & fast-flux
const INDICATOR_TYPE_SUCCESS_TTL_HOURS: Partial<Record<IndicatorType, number>> = {
  hash_sha256: HASH_SUCCESS_TTL_HOURS,
  hash_md5: HASH_SUCCESS_TTL_HOURS,
  ip: VOLATILE_SUCCESS_TTL_HOURS,
  domain: VOLATILE_SUCCESS_TTL_HOURS,
  url: VOLATILE_SUCCESS_TTL_HOURS,
};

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

function ttlHoursForResult(
  claims: NormalizedClaim[],
  kind?: IntegrationKind,
  indicatorType?: IndicatorType
): number {
  if (claims.length === 0) {
    return Number(process.env.VENDOR_CACHE_EMPTY_TTL_HOURS ?? DEFAULT_EMPTY_TTL_HOURS);
  }
  // A kind with a long-lived success TTL (immutable evidence) wins over everything —
  // it's the strongest immutability claim — and stays tunable via VENDOR_CACHE_TTL_HOURS_<KIND>.
  const kindOverride = kind ? KIND_SUCCESS_TTL_HOURS[kind] : undefined;
  if (kindOverride !== undefined) {
    const kindEnv = process.env[`VENDOR_CACHE_TTL_HOURS_${kind!.toUpperCase()}`];
    return Number(kindEnv ?? kindOverride);
  }
  // Otherwise freshness follows what the indicator IS (hash immutable, IP/domain volatile),
  // tunable per-type via VENDOR_CACHE_TTL_HOURS_TYPE_<TYPE>. Types not in the table
  // (email) fall through to the global default.
  const typeOverride = indicatorType
    ? INDICATOR_TYPE_SUCCESS_TTL_HOURS[indicatorType]
    : undefined;
  if (typeOverride !== undefined) {
    const typeEnv = process.env[`VENDOR_CACHE_TTL_HOURS_TYPE_${indicatorType!.toUpperCase()}`];
    return Number(typeEnv ?? typeOverride);
  }
  return Number(process.env.VENDOR_CACHE_TTL_HOURS ?? DEFAULT_SUCCESS_TTL_HOURS);
}

export function vendorCacheExpiresAt(
  claims: NormalizedClaim[],
  kind?: IntegrationKind,
  indicatorType?: IndicatorType
): Date {
  const hours = ttlHoursForResult(claims, kind, indicatorType);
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
  const expiresAt = vendorCacheExpiresAt(input.claims, input.kind, input.indicatorType);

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
