import { describe, expect, it } from "vitest";
import { describeLookupEnrichmentFreshness } from "@/lib/ide/lookup-freshness";
import type { EnrichmentResult } from "@/lib/enrichment/types";

describe("describeLookupEnrichmentFreshness", () => {
  it("labels full library hits", () => {
    const enrichment: EnrichmentResult = {
      indicatorType: "ip",
      indicatorValue: "45.148.10.143",
      fromVendorLibrary: true,
      sources: [
        {
          kind: "virustotal",
          displayName: "VirusTotal",
          vendor: "VT",
          status: "success",
          libraryFetchedAt: "2026-07-20T12:00:00.000Z",
          claims: [],
        },
      ],
      claims: [],
      filledClaimTypes: [],
      durationMs: 5,
    };
    const label = describeLookupEnrichmentFreshness(enrichment);
    expect(label).toMatch(/library cache/);
  });

  it("labels live when no library stamps", () => {
    const enrichment: EnrichmentResult = {
      indicatorType: "ip",
      indicatorValue: "45.148.10.143",
      sources: [
        {
          kind: "virustotal",
          displayName: "VirusTotal",
          vendor: "VT",
          status: "success",
          claims: [],
        },
      ],
      claims: [],
      filledClaimTypes: [],
      durationMs: 1200,
    };
    expect(describeLookupEnrichmentFreshness(enrichment)).toBe("Sources · live");
  });
});
