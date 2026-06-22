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
    src_vt: {
      id: "src_vt",
      name: "VirusTotal",
      category: "vendor" as const,
      reliability: 0.7,
      independentDimension: "av_aggregator",
      agreementWith: {},
      description: "",
    },
  };

  it("detects vendor enrichment evidence on the indicator", () => {
    expect(indicatorHasStoredVendorEnrichment("ind_1", [])).toBe(false);
    expect(indicatorHasStoredVendorEnrichment("ind_1", [analystEvidence], sources)).toBe(false);
    expect(indicatorHasStoredVendorEnrichment("ind_1", [greynoiseEvidence], sources)).toBe(true);
  });

  it("detects seeded vendor evidence ingested from connectors", () => {
    const seededVt: Evidence = {
      ...greynoiseEvidence,
      id: "ev_004c",
      subjectId: "ind_1",
      sourceId: "src_vt",
      claimType: "reputation_assertion",
      claimValue: "VT: 47/72 AV detections, family IcedID.",
      chainOfCustody: [{ at: "2026-06-01T12:00:00.000Z", by: "src_vt", action: "ingested" }],
    };
    expect(indicatorHasStoredVendorEnrichment("ind_1", [seededVt], sources)).toBe(true);
    const result = enrichmentResultFromStoredEvidence(indicator, [seededVt], sources);
    expect(result?.sources[0]?.kind).toBe("virustotal");
  });

  it("rebuilds enrichment display from stored evidence", () => {
    const result = enrichmentResultFromStoredEvidence(
      indicator,
      [greynoiseEvidence],
      sources
    );

    expect(result?.sources).toHaveLength(1);
    expect(result?.sources[0]?.kind).toBe("greynoise");
    expect(result?.sources[0]?.claims[0]?.claimSummary).toContain("malicious");
    expect(result?.durationMs).toBe(0);
  });
});
