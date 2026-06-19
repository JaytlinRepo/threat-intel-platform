import { describe, expect, it } from "vitest";
import {
  enrichmentResultFromStoredEvidence,
  indicatorHasStoredVendorEnrichment,
} from "@/lib/enrichment/stored-vendor-data";
import type { Evidence, Indicator } from "@/lib/types";

const indicator: Indicator = {
  id: "ind_1",
  type: "ip",
  value: "203.0.113.50",
  state: "published",
  createdAt: "2026-01-01T00:00:00.000Z",
  submittedBy: "u_1",
  sensitivity: "TLP:GREEN",
  activityClass: "c2",
  tags: [],
  threatGroupIds: [],
  campaignIds: [],
  internalObservation: false,
  isMassScanner: false,
};

const greynoiseEvidence: Evidence = {
  id: "ev_ext_greynoise_203_0_113_50",
  subjectId: "ind_1",
  subjectKind: "indicator",
  claimType: "greynoise_classification",
  claimValue: "GreyNoise: malicious (Gafgyt)",
  sourceId: "src_greynoise",
  sourceConfidence: 0.85,
  observedAt: "2026-06-01T12:00:00.000Z",
  assertedAt: "2026-06-01T12:00:00.000Z",
  isTransitive: false,
  chainOfCustody: [{ at: "2026-06-01T12:00:00.000Z", by: "src_greynoise", action: "enriched" }],
  signal: "supporting",
};

const analystEvidence: Evidence = {
  ...greynoiseEvidence,
  id: "ev_analyst_1",
  sourceId: "src_analyst_priya",
  claimType: "human_analyst_assertion",
  chainOfCustody: [{ at: "2026-06-01T12:00:00.000Z", by: "u_1", action: "submitted" }],
};

describe("stored vendor enrichment", () => {
  it("detects vendor enrichment evidence on the indicator", () => {
    expect(indicatorHasStoredVendorEnrichment("ind_1", [])).toBe(false);
    expect(indicatorHasStoredVendorEnrichment("ind_1", [analystEvidence])).toBe(false);
    expect(indicatorHasStoredVendorEnrichment("ind_1", [greynoiseEvidence])).toBe(true);
  });

  it("rebuilds enrichment display from stored evidence", () => {
    const result = enrichmentResultFromStoredEvidence(
      indicator,
      [greynoiseEvidence],
      { src_greynoise: { id: "src_greynoise", name: "GreyNoise", category: "vendor", reliability: 0.9, independentDimension: "internet_scanning", agreementWith: {} } }
    );

    expect(result?.sources).toHaveLength(1);
    expect(result?.sources[0]?.kind).toBe("greynoise");
    expect(result?.sources[0]?.claims[0]?.claimSummary).toContain("malicious");
    expect(result?.durationMs).toBe(0);
  });
});
