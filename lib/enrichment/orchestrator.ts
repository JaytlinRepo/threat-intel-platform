// On-submit / on-demand enrichment — queries configured vendor APIs for one
// indicator and returns normalized claims. Presents resources, not rulings:
// each source's raw claim is surfaced separately for the analyst to weigh.

import { getAdapter } from "../connectors/registry";
import type { NormalizedClaim } from "../connectors/types";
import { AdapterError } from "../connectors/types";
import type { ClaimType, IndicatorType, IntegrationKind } from "../types";
import { enrichmentConfigForKind, hasAdapterCredentials } from "./credentials";
import type { EnrichmentResult, EnrichmentSourceResult } from "./types";
import type { Integration } from "../types";

/** Threat-intel adapters that support single-indicator lookup via pull config. */
const ENRICHMENT_BY_TYPE: Partial<Record<IndicatorType, IntegrationKind[]>> = {
  ip: ["greynoise", "abuseipdb", "virustotal", "mandiant", "recorded_future"],
  domain: ["virustotal", "mandiant", "recorded_future"],
  url: ["virustotal", "mandiant", "recorded_future", "abuse_ch"],
  hash_sha256: ["virustotal", "mandiant", "recorded_future"],
  hash_md5: ["virustotal", "mandiant"],
  email: [],
};

export interface EnrichIndicatorInput {
  tenantId: string;
  indicatorType: IndicatorType;
  indicatorValue: string;
  /** Used when resolveCredentials is omitted (client prototype / tests). */
  integrations?: Integration[];
  /** Server-side tenant vault — when set, overrides browser localStorage creds. */
  resolveCredentials?: (kind: IntegrationKind) => Record<string, string>;
  signal?: AbortSignal;
  /** When true, skip the shared vendor cache and call live APIs. */
  bypassCache?: boolean;
}

export async function enrichIndicator(input: EnrichIndicatorInput): Promise<EnrichmentResult> {
  const startedAt = Date.now();
  const value = input.indicatorValue.trim();
  const kinds = ENRICHMENT_BY_TYPE[input.indicatorType] ?? [];
  const sources: EnrichmentSourceResult[] = [];

  for (const kind of kinds) {
    sources.push(
      await enrichFromSource(kind, {
        tenantId: input.tenantId,
        indicatorType: input.indicatorType,
        indicatorValue: value,
        integrations: input.integrations ?? [],
        resolveCredentials: input.resolveCredentials,
        signal: input.signal,
        bypassCache: input.bypassCache,
      })
    );
  }

  const claims = sources.flatMap((s) => s.claims);
  const filledClaimTypes = claimTypesFromClaims(claims, input.indicatorType);

  return {
    indicatorType: input.indicatorType,
    indicatorValue: value,
    sources,
    claims,
    filledClaimTypes,
    durationMs: Date.now() - startedAt,
  };
}

async function enrichFromSource(
  kind: IntegrationKind,
  input: {
    tenantId: string;
    indicatorType: IndicatorType;
    indicatorValue: string;
    integrations: Integration[];
    resolveCredentials?: (kind: IntegrationKind) => Record<string, string>;
    signal?: AbortSignal;
    bypassCache?: boolean;
  }
): Promise<EnrichmentSourceResult> {
  const adapter = getAdapter(kind);
  const displayName = adapter?.descriptor.displayName ?? kind;
  const vendor = adapter?.descriptor.vendor ?? kind;

  if (!adapter) {
    return {
      kind,
      displayName,
      vendor,
      status: "skipped",
      claims: [],
      message: "Integration not wired yet.",
    };
  }

  const config = input.resolveCredentials
    ? input.resolveCredentials(kind)
    : enrichmentConfigForKind(kind, input.integrations ?? []);

  const greynoiseUnauthenticated =
    kind === "greynoise" &&
    input.indicatorType === "ip" &&
    !hasAdapterCredentials(kind, config);

  if (!hasAdapterCredentials(kind, config) && !greynoiseUnauthenticated) {
    return {
      kind,
      displayName,
      vendor,
      status: "skipped",
      claims: [],
      message:
        kind === "greynoise"
          ? "Add GREYNOISE_API_KEY to .env.local (restart dev server) or Profile → API keys → Save to server."
          : "No API credentials configured — ask an admin to set keys under Profile → API keys or deployment env.",
    };
  }

  const pullConfig = buildPullConfig(
    kind,
    input.indicatorType,
    input.indicatorValue,
    greynoiseUnauthenticated ? {} : config
  );
  if (greynoiseUnauthenticated) {
    (pullConfig as Record<string, unknown>).allowUnauthenticated = true;
  }
  if (kind === "greynoise" && input.indicatorType !== "ip") {
    return {
      kind,
      displayName,
      vendor,
      status: "skipped",
      claims: [],
      message: "GreyNoise enriches IP addresses only.",
    };
  }
  if (kind === "abuseipdb" && input.indicatorType !== "ip") {
    return {
      kind,
      displayName,
      vendor,
      status: "skipped",
      claims: [],
      message: "AbuseIPDB enriches IP addresses only.",
    };
  }

  try {
    const result = await adapter.pull({
      tenantId: input.tenantId,
      config: pullConfig,
      signal: input.signal,
      bypassVendorCache: input.bypassCache,
    });

    const claims = result.claims
      .filter((c) => c.indicatorValue === input.indicatorValue)
      .map((c) => normalizeClaimForKind(kind, c));

    if (claims.length === 0) {
      return {
        kind,
        displayName,
        vendor,
        status: "empty",
        claims: [],
        message:
          kind === "greynoise"
            ? "GreyNoise Community has no internet noise or RIOT record for this IP. Common DNS/resolver IPs often return empty — try an IP with scanning activity."
            : "Source returned no records for this indicator.",
        quotaUsedPct: result.quotaUsedPct,
      };
    }

    return {
      kind,
      displayName,
      vendor,
      status: "success",
      claims,
      quotaUsedPct: result.quotaUsedPct,
      message: greynoiseUnauthenticated
        ? "Community API (unauthenticated · ~10 lookups/day). Add GREYNOISE_API_KEY for 50/week with a free account."
        : undefined,
    };
  } catch (err) {
    const message =
      err instanceof AdapterError
        ? err.message
        : err instanceof Error
        ? err.message
        : String(err);
    return {
      kind,
      displayName,
      vendor,
      status: "error",
      claims: [],
      message,
    };
  }
}

function buildPullConfig(
  kind: IntegrationKind,
  type: IndicatorType,
  value: string,
  base: Record<string, string>
): Record<string, unknown> {
  switch (kind) {
    case "greynoise":
      return {
        ...base,
        watchlistIps: type === "ip" ? [value] : [],
        ...(process.env.GREYNOISE_API_TIER?.trim() === "enterprise"
          ? { apiTier: "enterprise" as const }
          : {}),
      };
    case "abuseipdb":
      return {
        ...base,
        watchlistIps: type === "ip" ? [value] : [],
        maxAgeInDays: 90,
      };
    case "virustotal":
      return { ...base, watchlist: [value], enrichmentDepth: "full" };
    case "abuse_ch":
      return { ...base, limit: 200 };
    default:
      return { ...base };
  }
}

function normalizeClaimForKind(kind: IntegrationKind, claim: NormalizedClaim): NormalizedClaim {
  if (kind === "greynoise" && claim.claimType === "reputation_assertion") {
    return { ...claim, claimType: "greynoise_classification" };
  }
  return claim;
}

function claimTypesFromClaims(claims: NormalizedClaim[], type: IndicatorType): ClaimType[] {
  const set = new Set<ClaimType>();
  for (const c of claims) {
    set.add(c.claimType);
    if (c.claimType === "reputation_assertion") set.add("reputation_assertion");
    if (c.hints?.tags?.length) {
      /* tags only — no claim type */
    }
  }
  if (type === "ip" && claims.some((c) => c.claimType === "greynoise_classification")) {
    set.add("greynoise_classification");
  }
  return [...set];
}

export function applicableEnrichmentKinds(type: IndicatorType): IntegrationKind[] {
  return ENRICHMENT_BY_TYPE[type] ?? [];
}
