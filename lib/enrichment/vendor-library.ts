// Public vendor enrichment library — platform-wide store of external API pulls.
// Shared across all tenants and instances on the same DATABASE_URL. Tenant-private
// analyst submissions and internal telemetry never enter this layer.

import { getAdapter } from "../connectors/registry";
import type { NormalizedClaim } from "../connectors/types";
import { readVendorEnrichmentCache } from "./cache";
import { libraryPullConfigCandidates } from "./pull-config";
import { enrichmentSourceHasDisplayableData, displayableClaimsForVendorUi } from "./vendor-display";
import type { EnrichmentResult, EnrichmentSourceResult } from "./types";
import type { IndicatorType, IntegrationKind, ClaimType } from "../types";
import { applicableEnrichmentKinds } from "./orchestrator";
import {
  indicatorValuesMatch,
  normalizeIndicatorValue,
} from "../indicator-normalize";

function normalizeClaimForKind(kind: IntegrationKind, claim: NormalizedClaim): NormalizedClaim {
  if (kind === "greynoise" && claim.claimType === "reputation_assertion") {
    return { ...claim, claimType: "greynoise_classification" };
  }
  return claim;
}

async function readLibrarySource(
  kind: IntegrationKind,
  indicatorType: IndicatorType,
  indicatorValue: string
): Promise<EnrichmentSourceResult | null> {
  const adapter = getAdapter(kind);
  const displayName = adapter?.descriptor.displayName ?? kind;
  const vendor = adapter?.descriptor.vendor ?? kind;

  if (kind === "greynoise" && indicatorType !== "ip") return null;
  if (kind === "abuseipdb" && indicatorType !== "ip") return null;

  const candidates = libraryPullConfigCandidates(kind, indicatorType, indicatorValue);
  let cached: Awaited<ReturnType<typeof readVendorEnrichmentCache>> = null;

  for (const pullConfig of candidates) {
    const hit = await readVendorEnrichmentCache({
      kind,
      indicatorType,
      indicatorValue,
      pullConfig,
    });
    if (!hit) continue;
    if (!cached || hit.claims.length > 0) {
      cached = hit;
      if (hit.claims.length > 0) break;
    }
  }

  if (!cached) return null;

  const claims = cached.claims
    .filter((c) => indicatorValuesMatch(indicatorType, indicatorValue, c.indicatorType, c.indicatorValue))
    .map((c) => ({
      ...normalizeClaimForKind(kind, c),
      indicatorValue,
    }));

  if (displayableClaimsForVendorUi(claims).length === 0) {
    return {
      kind,
      displayName,
      vendor,
      status: "empty",
      claims,
      message:
        claims[0]?.claimSummary ??
        "No vendor record in the public enrichment library for this indicator.",
      quotaUsedPct: cached.quotaUsedPct,
      libraryFetchedAt: cached.fetchedAt.toISOString(),
    };
  }

  return {
    kind,
    displayName,
    vendor,
    status: "success",
    claims,
    quotaUsedPct: cached.quotaUsedPct,
    libraryFetchedAt: cached.fetchedAt.toISOString(),
  };
}

/** Read the shared vendor library for one indicator — no API calls, no tenant credentials. */
export async function readVendorEnrichmentLibrary(input: {
  indicatorType: IndicatorType;
  indicatorValue: string;
  kinds?: IntegrationKind[];
}): Promise<EnrichmentResult> {
  const startedAt = Date.now();
  const value = normalizeIndicatorValue(input.indicatorType, input.indicatorValue);
  const kinds = input.kinds ?? applicableEnrichmentKinds(input.indicatorType);
  const sources: EnrichmentSourceResult[] = [];

  for (const kind of kinds) {
    const source = await readLibrarySource(kind, input.indicatorType, value);
    if (source) sources.push(source);
  }

  const claims = sources.flatMap((s) => s.claims);
  const filledClaimTypes = [...new Set(claims.map((c) => c.claimType))] as ClaimType[];

  return {
    indicatorType: input.indicatorType,
    indicatorValue: value,
    sources,
    claims,
    filledClaimTypes,
    durationMs: Date.now() - startedAt,
    fromVendorLibrary: true,
  };
}

export function vendorLibraryHasDisplayableData(result: EnrichmentResult | null): boolean {
  if (!result) return false;
  return result.sources.some((s) => enrichmentSourceHasDisplayableData(s));
}
