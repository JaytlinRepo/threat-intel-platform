import { describe, expect, it } from "vitest";
import { vendorEnrichmentCacheKey } from "@/lib/enrichment/vendor-cache-keys";
import { normalizeIndicatorValue } from "@/lib/enrichment/vendor-cache-normalize";
import { vendorCacheExpiresAt } from "@/lib/enrichment/cache";

describe("normalizeIndicatorValue", () => {
  it("lowercases domains and hashes for cross-tenant cache hits", () => {
    expect(normalizeIndicatorValue("domain", "Example.COM")).toBe("example.com");
    expect(normalizeIndicatorValue("hash_sha256", "ABCDEF")).toBe("abcdef");
    expect(normalizeIndicatorValue("ip", "8.8.8.8")).toBe("8.8.8.8");
  });
});

describe("vendorEnrichmentCacheKey", () => {
  it("partitions VirusTotal by enrichment depth", () => {
    expect(vendorEnrichmentCacheKey("virustotal", { enrichmentDepth: "full" })).toBe("full");
    expect(vendorEnrichmentCacheKey("virustotal", {})).toBe("reputation");
  });

  it("partitions AbuseIPDB by maxAgeInDays", () => {
    expect(vendorEnrichmentCacheKey("abuseipdb", { maxAgeInDays: 90, verbose: true })).toBe(
      "maxAge:90:verbose"
    );
    expect(vendorEnrichmentCacheKey("abuseipdb", { maxAgeInDays: 90 })).toBe("maxAge:90");
    expect(vendorEnrichmentCacheKey("abuseipdb", {})).toBe("default");
  });

  it("partitions GreyNoise by tier and auth mode", () => {
    expect(vendorEnrichmentCacheKey("greynoise", { allowUnauthenticated: true })).toBe(
      "community:unauthenticated"
    );
    expect(vendorEnrichmentCacheKey("greynoise", { apiTier: "enterprise" })).toBe("enterprise");
    expect(vendorEnrichmentCacheKey("greynoise", {})).toBe("community");
  });
});

describe("vendorCacheExpiresAt", () => {
  it("uses shorter TTL for empty claim sets", () => {
    const empty = vendorCacheExpiresAt([]);
    const withClaims = vendorCacheExpiresAt([
      {
        externalId: "x",
        indicatorType: "ip",
        indicatorValue: "1.2.3.4",
        claimType: "reputation_assertion",
        claimSummary: "test",
        sourceConfidence: 0.5,
        observedAt: "2026-01-01T00:00:00.000Z",
        assertedAt: "2026-01-01T00:00:00.000Z",
        signal: "neutral",
      },
    ]);
    expect(withClaims.getTime() - empty.getTime()).toBeGreaterThan(0);
  });
});
