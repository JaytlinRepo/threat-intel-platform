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
    case "abuseipdb":
      return pullConfig.maxAgeInDays ? `maxAge:${pullConfig.maxAgeInDays}` : "default";
    default:
      return "default";
  }
}
