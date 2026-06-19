import type { IntegrationKind } from "../types";

/** Stable cache partition per vendor pull configuration. */
export function vendorEnrichmentCacheKey(
  kind: IntegrationKind,
  pullConfig: Record<string, unknown>
): string {
  switch (kind) {
    case "virustotal":
      return pullConfig.enrichmentDepth === "full" ? "full" : "reputation";
    case "greynoise":
      if (pullConfig.allowUnauthenticated) return "community:unauthenticated";
      if (pullConfig.apiTier === "enterprise") return "enterprise";
      return "community";
    case "abuseipdb": {
      const age = pullConfig.maxAgeInDays ? `maxAge:${pullConfig.maxAgeInDays}` : "default";
      return pullConfig.verbose ? `${age}:verbose` : age;
    }
    default:
      return "default";
  }
}
