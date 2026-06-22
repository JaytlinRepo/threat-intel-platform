import { describe, expect, it } from "vitest";
import {
  enrichmentAutoRefreshDays,
  isEnrichmentDataStale,
  isVendorLibraryEnrichmentStale,
  latestStoredVendorEnrichmentAt,
  shouldSkipAutoEnrichment,
} from "@/lib/enrichment/enrichment-staleness";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { Evidence } from "@/lib/types";

const NOW = Date.parse("2026-06-16T12:00:00.000Z");
const FRESH = "2026-06-14T12:00:00.000Z";
const STALE = "2026-06-01T12:00:00.000Z";

const vendorEvidence = (assertedAt: string): Evidence => ({
  id: "ev_ext_gn",
  subjectId: "ind_x",
  subjectKind: "indicator",
  claimType: "greynoise_classification",
  claimValue: "GreyNoise: benign",
  sourceId: "src_greynoise",
  sourceConfidence: 0.9,
  observedAt: assertedAt,
  assertedAt,
  isTransitive: false,
  chainOfCustody: [{ at: assertedAt, by: "src_greynoise", action: "enriched" }],
  signal: "contradicting",
});

const sources = {
  src_greynoise: {
    id: "src_greynoise",
    name: "GreyNoise",
    category: "vendor" as const,
    reliability: 0.9,
    independentDimension: "internet_scanning",
    agreementWith: {},
    description: "",
  },
};

describe("enrichment staleness", () => {
  it("defaults to a seven-day refresh window", () => {
    expect(enrichmentAutoRefreshDays()).toBe(7);
  });

  it("treats missing timestamps as stale", () => {
    expect(isEnrichmentDataStale(undefined, NOW)).toBe(true);
  });

  it("detects fresh vs stale enrichment", () => {
    expect(isEnrichmentDataStale(FRESH, NOW)).toBe(false);
    expect(isEnrichmentDataStale(STALE, NOW)).toBe(true);
  });

  it("reads the latest vendor enrichment timestamp from evidence", () => {
    const at = latestStoredVendorEnrichmentAt("ind_x", [
      vendorEvidence(STALE),
      vendorEvidence(FRESH),
    ], sources);
    expect(at).toBe(new Date(FRESH).toISOString());
  });

  it("skips auto-enrich only when stored vendor data is fresh", () => {
    expect(shouldSkipAutoEnrichment("ind_x", [], NOW, sources)).toBe(false);
    expect(shouldSkipAutoEnrichment("ind_x", [vendorEvidence(STALE)], NOW, sources)).toBe(false);
    expect(shouldSkipAutoEnrichment("ind_x", [vendorEvidence(FRESH)], NOW, sources)).toBe(true);
  });

  it("treats stale vendor library results as expired", () => {
    const result: EnrichmentResult = {
      indicatorType: "ip",
      indicatorValue: "203.0.113.1",
      sources: [
        {
          kind: "greynoise",
          displayName: "GreyNoise",
          vendor: "GreyNoise",
          status: "success",
          claims: [],
          libraryFetchedAt: STALE,
        },
      ],
      claims: [],
      filledClaimTypes: [],
      durationMs: 0,
      fromVendorLibrary: true,
    };
    expect(isVendorLibraryEnrichmentStale(result, NOW)).toBe(true);
  });
});
