import type { IndicatorType, IntegrationKind } from "../types";

/** Pull config for on-demand indicator enrichment — must match adapter cache partitions. */
export function buildEnrichmentPullConfig(
  kind: IntegrationKind,
  type: IndicatorType,
  value: string,
  base: Record<string, string>,
  options?: { greynoiseUnauthenticated?: boolean }
): Record<string, unknown> {
  switch (kind) {
    case "greynoise":
      return {
        ...base,
        watchlistIps: type === "ip" ? [value] : [],
        ...(options?.greynoiseUnauthenticated ? { allowUnauthenticated: true } : {}),
        ...(process.env.GREYNOISE_API_TIER?.trim() === "enterprise"
          ? { apiTier: "enterprise" as const }
          : {}),
      };
    case "abuseipdb":
      return {
        ...base,
        watchlistIps: type === "ip" ? [value] : [],
        // 365 is the AbuseIPDB /check hard maximum. A wide window surfaces the
        // last year of report rows; the scorer decays each by its true age via
        // recencyMultiplier (human_analyst_assertion half-life 180d), so old
        // reports contribute proportionally less rather than being discarded at
        // a hard 90-day cliff.
        maxAgeInDays: 365,
        verbose: true,
      };
    case "virustotal":
      return { ...base, watchlist: [value], enrichmentDepth: "full" };
    case "shodan":
      return { ...base, watchlistIps: type === "ip" ? [value] : [] };
    case "alienvault_otx":
      return {
        ...base,
        enrichmentMode: "lookup",
        lookupType: type,
        lookupValue: value,
      };
    case "abuse_ch":
      return {
        ...base,
        enrichmentMode: "lookup",
        lookupType: type,
        lookupValue: value,
        limit: 200,
      };
    case "mandiant":
      return {
        ...base,
        enrichmentMode: "lookup",
        lookupType: type,
        lookupValue: value,
      };
    case "recorded_future":
      return {
        ...base,
        enrichmentMode: "lookup",
        lookupType: type,
        lookupValue: value,
      };
    case "misp":
      return {
        ...base,
        enrichmentMode: "lookup",
        lookupType: type,
        lookupValue: value,
      };
    case "hatching_triage":
      return {
        ...base,
        lookupType: type,
        lookupValue: value,
      };
    case "rdap":
    case "crt_sh":
    case "openphish":
    case "tor_exit":
    case "google_safe_browsing":
    case "circl_hashlookup":
      return { ...base, lookupType: type, lookupValue: value };
    default:
      return { ...base };
  }
}

/** Cache partitions to consult when reading the shared library (e.g. GreyNoise auth modes). */
export function libraryPullConfigCandidates(
  kind: IntegrationKind,
  type: IndicatorType,
  value: string
): Record<string, unknown>[] {
  switch (kind) {
    case "greynoise":
      if (type !== "ip") return [];
      return [
        { watchlistIps: [value], apiTier: "enterprise" as const },
        buildEnrichmentPullConfig(kind, type, value, {}, { greynoiseUnauthenticated: true }),
        buildEnrichmentPullConfig(kind, type, value, {}),
      ];
    case "shodan":
      if (type !== "ip") return [];
      return [buildEnrichmentPullConfig(kind, type, value, {})];
    default:
      return [buildEnrichmentPullConfig(kind, type, value, {})];
  }
}
