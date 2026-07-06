import { isVendorEnrichmentCacheEnabled } from "@/lib/enrichment/cache";
import {
  listStagingVendorCacheEntries,
  removeStagingVendorCacheIfUnchanged,
  stagingVendorCacheKey,
  toVendorEnrichmentCacheWrite,
} from "@/lib/enrichment/staging-cache";
import { upsertVendorEnrichmentCache } from "@/lib/persistence/repositories/vendor-cache";

export type VendorCacheFlushResult = {
  skipped: boolean;
  reason?: string;
  flushed: number;
  expiredDropped: number;
  errors: number;
};

/** Persist in-process staging entries to Postgres — run weekly via cron. */
export async function flushVendorEnrichmentCacheJob(): Promise<VendorCacheFlushResult> {
  if (!isVendorEnrichmentCacheEnabled()) {
    return {
      skipped: true,
      reason: "vendor_cache_disabled",
      flushed: 0,
      expiredDropped: 0,
      errors: 0,
    };
  }

  const now = Date.now();
  const entries = listStagingVendorCacheEntries();
  let flushed = 0;
  let expiredDropped = 0;
  let errors = 0;

  for (const entry of entries) {
    const key = stagingVendorCacheKey(entry);
    if (entry.expiresAt.getTime() <= now) {
      if (removeStagingVendorCacheIfUnchanged(entry)) expiredDropped += 1;
      continue;
    }

    try {
      await upsertVendorEnrichmentCache(toVendorEnrichmentCacheWrite(entry));
      if (removeStagingVendorCacheIfUnchanged(entry)) flushed += 1;
    } catch (error) {
      errors += 1;
      console.error("[vendor-cache-flush] failed", key, error);
    }
  }

  return { skipped: false, flushed, expiredDropped, errors };
}
