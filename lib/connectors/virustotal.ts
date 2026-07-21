// VirusTotal v3 adapter — pulls entity reports for a tenant watchlist of
// indicators (IPs, domains, file hashes). VT's per-entity endpoints return
// last_analysis_stats; we map malicious + suspicious detections to a
// reputation_assertion claim. On-demand enrichment (enrichmentDepth: full)
// also fetches network metadata and DNS resolutions.
//
// API docs: https://docs.virustotal.com/reference/overview
//
import { REF } from "../reference-iocs";

import type {
  Adapter,
  AdapterContext,
  AdapterResult,
} from "./types";
import { AdapterError } from "./types";
import { createVendorCacheStatusTracker, withVendorEnrichmentCache } from "../enrichment/cache";
import {
  entityRoute,
  fetchVirusTotalEnrichment,
  indicatorTypeForValue,
} from "./virustotal-enrichment";

interface VirusTotalConfig {
  apiKey?: string;
  /** Values to enrich on each pull — prototype seeds from inventory;
   *  production reads the per-tenant watchlist. */
  watchlist?: string[];
  /** full = metadata + resolutions (on-demand enrichment). Default reputation-only. */
  enrichmentDepth?: "reputation" | "full";
}

export const virustotalAdapter: Adapter = {
  descriptor: {
    kind: "virustotal",
    vendor: "Google",
    displayName: "VirusTotal",
    defaultPollIntervalMinutes: 60,
    authFields: [
      {
        key: "apiKey",
        label: "API key",
        kind: "secret",
        helper: "VirusTotal API key (v3). Public API tier is sufficient for prototyping.",
      },
    ],
  },

  async pull(ctx: AdapterContext): Promise<AdapterResult> {
    const config = ctx.config as VirusTotalConfig;
    if (!config.apiKey) {
      return fixtureResult();
    }

    const values = resolvePullTargets(config, ctx);
    if (values.length === 0) {
      return { claims: [], newestObservedAt: undefined };
    }

    const http = ctx.fetch ?? fetch;
    const claims: import("./types").NormalizedClaim[] = [];
    let quotaUsedPct: number | undefined;
    let newest = 0;
    const cacheStatus = createVendorCacheStatusTracker();

    for (const value of values) {
      if (ctx.signal?.aborted) {
        throw new AdapterError("transient", "pull cancelled by caller");
      }

      if (!entityRoute(value)) continue;

      const enrichmentDepth = config.enrichmentDepth ?? "reputation";
      const pullConfig = { enrichmentDepth };

      try {
        const cached = await withVendorEnrichmentCache({
          lastFetchedByTenantId: ctx.tenantId,
          kind: "virustotal",
          indicatorType: indicatorTypeForValue(value),
          indicatorValue: value,
          pullConfig,
          bypassCache: ctx.bypassVendorCache,
          fetch: async () => {
            const bundle = await fetchVirusTotalEnrichment(value, {
              apiKey: config.apiKey!,
              enrichmentDepth,
              lastPullAt: ctx.lastPullAt,
              fetch: http,
              signal: ctx.signal,
            });
            return { claims: bundle.claims, quotaUsedPct: bundle.quotaUsedPct };
          },
        });

        cacheStatus.record(cached);
        if (cached.quotaUsedPct != null) quotaUsedPct = cached.quotaUsedPct;

        for (const claim of cached.claims) {
          claims.push(claim);
          const t = new Date(claim.observedAt).getTime();
          if (t > newest) newest = t;
        }
      } catch (err) {
        if (err instanceof AdapterError) throw err;
        throw new AdapterError(
          "permanent",
          err instanceof Error ? err.message : String(err)
        );
      }
    }

    return {
      claims,
      newestObservedAt: newest ? new Date(newest).toISOString() : undefined,
      quotaUsedPct,
      ...cacheStatus.result(),
    };
  },
};

function resolvePullTargets(config: VirusTotalConfig, ctx: AdapterContext): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of [
    ...(config.watchlist ?? []),
    ...(ctx.inventoryIndicators?.map((i) => i.value) ?? []),
  ]) {
    const value = raw.trim();
    if (!value) continue;
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(value);
  }
  return out;
}

function fixtureResult(): AdapterResult {
  const now = new Date().toISOString();
  return {
    claims: [
      {
        externalId: "virustotal:fixture:sha256",
        indicatorType: "hash_sha256",
        indicatorValue: REF.eicarSha256,
        claimType: "reputation_assertion",
        claimSummary: "VirusTotal: 47/72 malicious · 4 suspicious · 2 harmless (72 engines)",
        sourceConfidence: 0.82,
        observedAt: now,
        assertedAt: now,
        signal: "supporting",
        hints: { tags: ["icedid", "loader", "trojan"] },
      },
      {
        externalId: "virustotal:fixture:domain",
        indicatorType: "domain",
        indicatorValue: REF.provisionalDomain,
        claimType: "reputation_assertion",
        claimSummary: "VirusTotal: 0 malicious · 1 suspicious · 12 harmless (13 engines)",
        sourceConfidence: 0.45,
        observedAt: now,
        assertedAt: now,
        signal: "neutral",
        hints: { tags: ["phishing"] },
      },
    ],
    newestObservedAt: now,
    quotaUsedPct: 0.12,
  };
}

export { entityRoute } from "./virustotal-enrichment";
