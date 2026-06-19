import { describe, expect, it } from "vitest";
import { applicableEnrichmentKinds } from "@/lib/enrichment/orchestrator";
import { indicatorHasStoredVendorEnrichment } from "@/lib/enrichment/stored-vendor-data";
import type { Evidence } from "@/lib/types";

describe("useIndicatorEnrichment prerequisites", () => {
  it("enriches common indicator types on open", () => {
    expect(applicableEnrichmentKinds("ip")).toContain("virustotal");
    expect(applicableEnrichmentKinds("ip")).toContain("greynoise");
    expect(applicableEnrichmentKinds("ip")).toContain("abuseipdb");
    expect(applicableEnrichmentKinds("domain")).toContain("virustotal");
  });

  it("skips auto-enrich when vendor enrichment evidence already exists", () => {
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
    expect(indicatorHasStoredVendorEnrichment("ind_x", [evidence])).toBe(true);
    expect(indicatorHasStoredVendorEnrichment("ind_other", [evidence])).toBe(false);
  });
});
