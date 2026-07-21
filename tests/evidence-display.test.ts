import { describe, expect, it } from "vitest";
import { groupEvidenceForDisplay } from "@/lib/evidence-display";
import type { Evidence } from "@/lib/types";

describe("groupEvidenceForDisplay", () => {
  it("collapses vendor enrichment claims into collapsed groups", () => {
    const evidence: Evidence[] = [
      {
        id: "e1",
        subjectId: "ind1",
        subjectKind: "indicator",
        claimType: "human_analyst_assertion",
        claimValue: "Analyst saw C2 beacon",
        sourceId: "src_analyst",
        sourceConfidence: 0.9,
        observedAt: "2026-05-01T00:00:00.000Z",
        assertedAt: "2026-05-01T00:00:00.000Z",
        isTransitive: false,
        chainOfCustody: [{ at: "2026-05-01T00:00:00.000Z", by: "u1", action: "submitted" }],
        signal: "supporting",
      },
      {
        id: "e2",
        subjectId: "ind1",
        subjectKind: "indicator",
        claimType: "reputation_assertion",
        claimValue: "AbuseIPDB: 90% abuse confidence",
        sourceId: "src_abuseipdb",
        sourceConfidence: 0.9,
        observedAt: "2026-05-02T00:00:00.000Z",
        assertedAt: "2026-05-02T00:00:00.000Z",
        isTransitive: false,
        chainOfCustody: [{ at: "2026-05-02T00:00:00.000Z", by: "system", action: "enriched" }],
        signal: "supporting",
      },
    ];

    const groups = groupEvidenceForDisplay(evidence, {
      src_analyst: {
        id: "src_analyst",
        name: "Analyst",
        category: "human",
        reliability: 0.8,
        agreementWith: {},
        independentDimension: "human",
        description: "test",
      },
      src_abuseipdb: {
        id: "src_abuseipdb",
        name: "AbuseIPDB",
        category: "vendor",
        reliability: 0.7,
        agreementWith: {},
        independentDimension: "vendor",
        description: "test",
      },
    });

    expect(groups).toHaveLength(2);
    expect(groups[0].collapsed).toBe(false);
    expect(groups[1].collapsed).toBe(true);
    expect(groups[1].label).toContain("AbuseIPDB enrichment");
  });
});
