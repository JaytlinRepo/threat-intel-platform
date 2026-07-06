// In-process staging for vendor enrichment pulls — written on every live fetch,
// flushed to Postgres weekly (see flush-vendor-enrichment-cache job).

import type { NormalizedClaim } from "../connectors/types";
import type { IndicatorType, IntegrationKind } from "../types";
import type { VendorEnrichmentCacheHit } from "@/lib/persistence/repositories/vendor-cache";
import type { VendorEnrichmentCacheWrite } from "@/lib/persistence/repositories/vendor-cache";

export interface StagingVendorCacheEntry {
  kind: IntegrationKind;
  indicatorType: IndicatorType;
  indicatorValue: string;
  cacheKey: string;
  claims: NormalizedClaim[];
  quotaUsedPct?: number;
  fetchedAt: Date;
  expiresAt: Date;
  lastFetchedByTenantId?: string;
  /** Monotonic per-key generation — detects concurrent overwrites during flush. */
  writeGeneration: number;
}

const staging = new Map<string, StagingVendorCacheEntry>();
const writeGenerationByKey = new Map<string, number>();

export function stagingVendorCacheKey(input: {
  kind: IntegrationKind;
  indicatorType: IndicatorType;
  indicatorValue: string;
  cacheKey: string;
}): string {
  return `${input.kind}\0${input.indicatorType}\0${input.indicatorValue}\0${input.cacheKey}`;
}

export function readStagingVendorCache(input: {
  kind: IntegrationKind;
  indicatorType: IndicatorType;
  indicatorValue: string;
  cacheKey: string;
}): VendorEnrichmentCacheHit | null {
  const key = stagingVendorCacheKey(input);
  const entry = staging.get(key);
  if (!entry) return null;
  if (entry.expiresAt.getTime() <= Date.now()) {
    staging.delete(key);
    return null;
  }
  return {
    claims: entry.claims,
    quotaUsedPct: entry.quotaUsedPct,
    fetchedAt: entry.fetchedAt,
    fromCache: true,
  };
}

export function writeStagingVendorCache(input: {
  kind: IntegrationKind;
  indicatorType: IndicatorType;
  indicatorValue: string;
  cacheKey: string;
  claims: NormalizedClaim[];
  quotaUsedPct?: number;
  expiresAt: Date;
  lastFetchedByTenantId?: string;
}): void {
  const key = stagingVendorCacheKey(input);
  const writeGeneration = (writeGenerationByKey.get(key) ?? 0) + 1;
  writeGenerationByKey.set(key, writeGeneration);
  staging.set(key, {
    kind: input.kind,
    indicatorType: input.indicatorType,
    indicatorValue: input.indicatorValue,
    cacheKey: input.cacheKey,
    claims: input.claims,
    quotaUsedPct: input.quotaUsedPct,
    fetchedAt: new Date(),
    expiresAt: input.expiresAt,
    lastFetchedByTenantId: input.lastFetchedByTenantId,
    writeGeneration,
  });
}

export function listStagingVendorCacheEntries(): StagingVendorCacheEntry[] {
  return [...staging.values()];
}

export function removeStagingVendorCacheKeys(keys: string[]): void {
  for (const key of keys) staging.delete(key);
}

/** Remove only if staging still holds the same snapshot (avoids dropping concurrent refreshes). */
export function removeStagingVendorCacheIfUnchanged(entry: StagingVendorCacheEntry): boolean {
  const key = stagingVendorCacheKey(entry);
  const current = staging.get(key);
  if (!current) return false;
  if (current.writeGeneration !== entry.writeGeneration) return false;
  staging.delete(key);
  writeGenerationByKey.delete(key);
  return true;
}

export function clearStagingVendorCacheForTests(): void {
  staging.clear();
  writeGenerationByKey.clear();
}

export function stagingVendorCacheCount(): number {
  return staging.size;
}

export function toVendorEnrichmentCacheWrite(
  entry: StagingVendorCacheEntry
): VendorEnrichmentCacheWrite {
  return {
    kind: entry.kind,
    indicatorType: entry.indicatorType,
    indicatorValue: entry.indicatorValue,
    cacheKey: entry.cacheKey,
    claims: entry.claims,
    quotaUsedPct: entry.quotaUsedPct,
    expiresAt: entry.expiresAt,
    lastFetchedByTenantId: entry.lastFetchedByTenantId,
  };
}
