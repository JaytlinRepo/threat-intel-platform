import { describe, expect, it, vi, beforeEach } from "vitest";
import { buildEnrichmentPullConfig } from "@/lib/enrichment/pull-config";
import {
  readVendorEnrichmentLibrary,
  vendorLibraryHasDisplayableData,
} from "@/lib/enrichment/vendor-library";
import * as cacheModule from "@/lib/enrichment/cache";

describe("buildEnrichmentPullConfig", () => {
  it("includes verbose AbuseIPDB enrichment partition", () => {
    expect(buildEnrichmentPullConfig("abuseipdb", "ip", "1.2.3.4", {})).toEqual({
      watchlistIps: ["1.2.3.4"],
      maxAgeInDays: 365,
      verbose: true,
    });
  });
});

describe("vendorLibraryHasDisplayableData", () => {
  it("returns true when library has successful vendor claims", () => {
    expect(
      vendorLibraryHasDisplayableData({
        indicatorType: "ip",
        indicatorValue: "1.2.3.4",
        durationMs: 1,
        filledClaimTypes: ["reputation_assertion"],
        claims: [],
        sources: [
          {
            kind: "virustotal",
            displayName: "VirusTotal",
            vendor: "Google",
            status: "success",
            claims: [
              {
                externalId: "vt:1",
                indicatorType: "ip",
                indicatorValue: "1.2.3.4",
                claimType: "reputation_assertion",
                claimSummary: "VT: malicious",
                sourceConfidence: 0.8,
                observedAt: "2026-01-01T00:00:00.000Z",
                assertedAt: "2026-01-01T00:00:00.000Z",
                signal: "supporting",
              },
            ],
          },
        ],
      })
    ).toBe(true);
  });
});

describe("readVendorEnrichmentLibrary", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("reads shared library entries without credentials", async () => {
    vi.spyOn(cacheModule, "readVendorEnrichmentCache").mockImplementation(async (input) => {
      if (input.kind === "greynoise") {
        return {
          claims: [
            {
              externalId: "gn:1",
              indicatorType: "ip",
              indicatorValue: "203.0.113.7",
              claimType: "reputation_assertion",
              claimSummary: "GreyNoise: malicious",
              sourceConfidence: 0.8,
              observedAt: "2026-01-01T00:00:00.000Z",
              assertedAt: "2026-01-01T00:00:00.000Z",
              signal: "supporting",
            },
          ],
          quotaUsedPct: 0.1,
          fetchedAt: new Date("2026-01-01T00:00:00.000Z"),
          fromCache: true,
        };
      }
      return null;
    });

    const result = await readVendorEnrichmentLibrary({
      indicatorType: "ip",
      indicatorValue: "203.0.113.7",
      kinds: ["greynoise"],
    });

    expect(result.fromVendorLibrary).toBe(true);
    expect(result.sources).toHaveLength(1);
    expect(result.sources[0]?.claims[0]?.claimType).toBe("greynoise_classification");
    expect(cacheModule.readVendorEnrichmentCache).toHaveBeenCalled();
  });
});
