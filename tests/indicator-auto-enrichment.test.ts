import { describe, expect, it } from "vitest";
import { shouldSkipAutoEnrichment } from "@/lib/enrichment/enrichment-staleness";
import { applicableEnrichmentKinds } from "@/lib/enrichment/orchestrator";
import { indicatorHasStoredVendorEnrichment } from "@/lib/enrichment/stored-vendor-data";
import type { Evidence } from "@/lib/types";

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

describe("useIndicatorEnrichment prerequisites", () => {
  it("enriches common indicator types on open", () => {
    expect(applicableEnrichmentKinds("ip")).toContain("virustotal");
    expect(applicableEnrichmentKinds("ip")).toContain("greynoise");
    expect(applicableEnrichmentKinds("ip")).toContain("abuseipdb");
    expect(applicableEnrichmentKinds("domain")).toContain("virustotal");
  });

  it("skips auto-enrich when fresh vendor enrichment evidence exists", () => {
    const evidence: Evidence = {
      id: "ev_ext_gn",
      subjectId: "ind_x",
      subjectKind: "indicator",
      claimType: "greynoise_classification",
      claimValue: "GreyNoise: benign",
      sourceId: "src_greynoise",
      sourceConfidence: 0.9,
      observedAt: "2026-06-14T12:00:00.000Z",
      assertedAt: "2026-06-14T12:00:00.000Z",
      isTransitive: false,
      chainOfCustody: [{ at: "2026-06-14T12:00:00.000Z", by: "src_greynoise", action: "enriched" }],
      signal: "contradicting",
    };
    expect(indicatorHasStoredVendorEnrichment("ind_x", [evidence], sources)).toBe(true);
    expect(indicatorHasStoredVendorEnrichment("ind_other", [evidence], sources)).toBe(false);
    const now = Date.parse("2026-06-16T12:00:00.000Z");
    expect(shouldSkipAutoEnrichment("ind_x", [evidence], now, sources)).toBe(true);
  });

  it("treats seeded ingested vendor evidence as on-file enrichment", () => {
    const evidence: Evidence = {
      id: "ev_003a",
      subjectId: "ind_x",
      subjectKind: "indicator",
      claimType: "greynoise_classification",
      claimValue: "GreyNoise classifies as benign scanner",
      sourceId: "src_greynoise",
      sourceConfidence: 0.97,
      observedAt: "2026-06-14T12:00:00.000Z",
      assertedAt: "2026-06-14T12:00:00.000Z",
      isTransitive: false,
      chainOfCustody: [{ at: "2026-06-14T12:00:00.000Z", by: "src_greynoise", action: "ingested" }],
      signal: "contradicting",
    };
    expect(indicatorHasStoredVendorEnrichment("ind_x", [evidence], sources)).toBe(true);
    const now = Date.parse("2026-06-16T12:00:00.000Z");
    expect(shouldSkipAutoEnrichment("ind_x", [evidence], now, sources)).toBe(true);
  });

  it("auto-enriches when vendor evidence is older than a week", () => {
    const evidence: Evidence = {
      id: "ev_ext_gn",
      subjectId: "ind_x",
      subjectKind: "indicator",
      claimType: "greynoise_classification",
      claimValue: "GreyNoise: benign",
      sourceId: "src_greynoise",
      sourceConfidence: 0.9,
      observedAt: "2026-01-01T00:00:00.000Z",
      assertedAt: "2026-01-01T00:00:00.000Z",
      isTransitive: false,
      chainOfCustody: [{ at: "2026-01-01T00:00:00.000Z", by: "src_greynoise", action: "enriched" }],
      signal: "contradicting",
    };
    const now = Date.parse("2026-06-16T12:00:00.000Z");
    expect(shouldSkipAutoEnrichment("ind_x", [evidence], now, sources)).toBe(false);
  });
});
