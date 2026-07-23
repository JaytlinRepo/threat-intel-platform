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

// Hard cap on in-memory staged entries between weekly flushes. Each entry holds
// full vendor claims JSON; without a ceiling a burst of live pulls (e.g. a large
// feed ingest) can grow this map unbounded until the next flush. Insertion-order
// (FIFO) eviction — Map preserves insertion order, and a write that updates an
// existing key re-inserts it at the end, so eviction naturally drops the entries
// least recently written.
const MAX_STAGING_ENTRIES = 2000;

const staging = new Map<string, StagingVendorCacheEntry>();
const writeGenerationByKey = new Map<string, number>();

function evictOldestStagingEntries(): void {
  while (staging.size > MAX_STAGING_ENTRIES) {
    const oldestKey = staging.keys().next().value;
    if (oldestKey === undefined) break;
    staging.delete(oldestKey);
    writeGenerationByKey.delete(oldestKey);
  }
}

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
  // Soft-expire only — leave the entry for readStagingVendorCacheStale / flush.
  if (entry.expiresAt.getTime() <= Date.now()) return null;
  return {
    claims: entry.claims,
    quotaUsedPct: entry.quotaUsedPct,
    fetchedAt: entry.fetchedAt,
    fromCache: true,
  };
}

/** Expired-or-fresh staging hit for last-known-good after a live timeout. */
export function readStagingVendorCacheStale(input: {
  kind: IntegrationKind;
  indicatorType: IndicatorType;
  indicatorValue: string;
  cacheKey: string;
}): VendorEnrichmentCacheHit | null {
  const entry = staging.get(stagingVendorCacheKey(input));
  if (!entry) return null;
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
  // Delete-then-set moves an already-staged key to the end of Map insertion
  // order, so FIFO eviction below drops the least-recently-written entries.
  staging.delete(key);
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
  evictOldestStagingEntries();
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
