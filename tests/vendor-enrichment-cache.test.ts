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

  it("partitions OTX so associated-file payloads do not hit reputation-only cache", () => {
    expect(vendorEnrichmentCacheKey("alienvault_otx", {})).toBe("associated_files_v1");
  });
});

describe("vendorCacheExpiresAt", () => {
  const claim = {
    externalId: "x",
    indicatorType: "ip" as const,
    indicatorValue: "1.2.3.4",
    claimType: "reputation_assertion" as const,
    claimSummary: "test",
    sourceConfidence: 0.5,
    observedAt: "2026-01-01T00:00:00.000Z",
    assertedAt: "2026-01-01T00:00:00.000Z",
    signal: "neutral" as const,
  };
  const hoursUntil = (d: Date) => (d.getTime() - Date.now()) / (60 * 60 * 1000);

  it("uses shorter TTL for empty claim sets", () => {
    const empty = vendorCacheExpiresAt([]);
    const withClaims = vendorCacheExpiresAt([claim]);
    expect(withClaims.getTime() - empty.getTime()).toBeGreaterThan(0);
  });

  it("caches immutable file hashes for 30 days", () => {
    expect(hoursUntil(vendorCacheExpiresAt([claim], undefined, "hash_sha256"))).toBeCloseTo(720, 0);
    expect(hoursUntil(vendorCacheExpiresAt([claim], undefined, "hash_md5"))).toBeCloseTo(720, 0);
  });

  it("caches volatile IP/domain/URL indicators for 24 hours", () => {
    expect(hoursUntil(vendorCacheExpiresAt([claim], undefined, "ip"))).toBeCloseTo(24, 0);
    expect(hoursUntil(vendorCacheExpiresAt([claim], undefined, "domain"))).toBeCloseTo(24, 0);
    expect(hoursUntil(vendorCacheExpiresAt([claim], undefined, "url"))).toBeCloseTo(24, 0);
  });

  it("falls through to the 7-day default for types without an override (email)", () => {
    expect(hoursUntil(vendorCacheExpiresAt([claim], undefined, "email"))).toBeCloseTo(168, 0);
  });

  it("lets an immutable-evidence kind override win over the IOC type", () => {
    // A sandbox detonation of a hash is 90d — the kind claim beats the 30d type default.
    expect(hoursUntil(vendorCacheExpiresAt([claim], "hatching_triage", "hash_sha256"))).toBeCloseTo(
      24 * 90,
      0
    );
  });
});
