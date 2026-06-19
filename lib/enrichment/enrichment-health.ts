import { prisma } from "@/lib/db/client";
import { getCatalogEntry, PLATFORM_ENRICHMENT_KINDS } from "@/lib/integration-catalog";
import { hasAdapterCredentials } from "@/lib/enrichment/credentials";
import { platformEnvCredentialsForKind } from "@/lib/server/tenant-credentials";
import type { IntegrationKind } from "@/lib/types";

export interface VendorKindHealth {
  kind: IntegrationKind;
  displayName: string;
  configured: boolean;
  cacheEntries: number;
  expiringWithin24h: number;
  lastFetchedAt?: string;
  latestQuotaUsedPct?: number;
}

export interface EnrichmentHealthSnapshot {
  backend: "disabled" | "active";
  refreshPolicyDays: number;
  kinds: VendorKindHealth[];
  totalCacheEntries: number;
  coalesceEnabled: true;
}

export async function getEnrichmentHealthSnapshot(
  refreshPolicyDays: number
): Promise<EnrichmentHealthSnapshot> {
  const kinds: VendorKindHealth[] = [];
  let totalCacheEntries = 0;

  const expiringCutoff = new Date(Date.now() + 24 * 60 * 60 * 1000);

  for (const kind of PLATFORM_ENRICHMENT_KINDS) {
    const entry = getCatalogEntry(kind);
    const configured = hasAdapterCredentials(
      kind,
      platformEnvCredentialsForKind(kind)
    );

    const [cacheEntries, expiringWithin24h, latest] = await Promise.all([
      prisma.vendorEnrichmentCache.count({ where: { kind } }),
      prisma.vendorEnrichmentCache.count({
        where: { kind, expiresAt: { lte: expiringCutoff } },
      }),
      prisma.vendorEnrichmentCache.findFirst({
        where: { kind },
        orderBy: { fetchedAt: "desc" },
        select: { fetchedAt: true, quotaUsedPct: true },
      }),
    ]);

    totalCacheEntries += cacheEntries;
    kinds.push({
      kind,
      displayName: entry?.displayName ?? kind,
      configured,
      cacheEntries,
      expiringWithin24h,
      lastFetchedAt: latest?.fetchedAt.toISOString(),
      latestQuotaUsedPct: latest?.quotaUsedPct ?? undefined,
    });
  }

  return {
    backend: "active",
    refreshPolicyDays,
    kinds,
    totalCacheEntries,
    coalesceEnabled: true,
  };
}

export function enrichmentHealthDisabled(refreshPolicyDays: number): EnrichmentHealthSnapshot {
  return {
    backend: "disabled",
    refreshPolicyDays,
    kinds: PLATFORM_ENRICHMENT_KINDS.map((kind) => {
      const entry = getCatalogEntry(kind);
      return {
        kind,
        displayName: entry?.displayName ?? kind,
        configured: hasAdapterCredentials(kind, platformEnvCredentialsForKind(kind)),
        cacheEntries: 0,
        expiringWithin24h: 0,
      };
    }),
    totalCacheEntries: 0,
    coalesceEnabled: true,
  };
}
