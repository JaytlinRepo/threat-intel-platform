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
  ip: ["greynoise", "virustotal", "mandiant", "recorded_future"],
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
  if (!hasAdapterCredentials(kind, config)) {
    return {
      kind,
      displayName,
      vendor,
      status: "skipped",
      claims: [],
      message: "No API credentials configured — ask an admin to set keys under Profile → Integrations or deployment env.",
    };
  }

  const pullConfig = buildPullConfig(kind, input.indicatorType, input.indicatorValue, config);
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

  try {
    const result = await adapter.pull({
      tenantId: input.tenantId,
      config: pullConfig,
      signal: input.signal,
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
        message: "Source returned no records for this indicator.",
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
      return { ...base, watchlistIps: type === "ip" ? [value] : [] };
    case "virustotal":
      return { ...base, watchlist: [value] };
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
