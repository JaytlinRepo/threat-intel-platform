import { describe, expect, it } from "vitest";
import {
  isEnrichmentEvidence,
  isEnrichmentSource,
  sourcesContributedByUser,
  sourcesWithContributions,
} from "@/lib/source-contributions";
import type { Evidence, Source } from "@/lib/types";

const sources: Source[] = [
  {
    id: "src_greynoise",
    name: "GreyNoise",
    category: "vendor",
    reliability: 0.94,
    independentDimension: "internet_scanning",
    agreementWith: {},
    description: "Enrichment API",
  },
  {
    id: "src_analyst_priya",
    name: "Priya Iyer (analyst)",
    category: "human",
    reliability: 0.9,
    independentDimension: "human_analyst_priya",
    agreementWith: {},
    description: "Analyst",
  },
  {
    id: "src_mandiant",
    name: "Mandiant",
    category: "feed",
    reliability: 0.86,
    independentDimension: "commercial_intel_b",
    agreementWith: {},
    description: "Feed",
  },
];

describe("source-contributions", () => {
  it("flags enrichment evidence by chain of custody", () => {
    const enriched: Evidence = {
      id: "ev_enriched",
      subjectId: "ind_1",
      subjectKind: "indicator",
      claimType: "greynoise_classification",
      claimValue: "scanner",
      sourceId: "src_greynoise",
      sourceConfidence: 0.9,
      observedAt: "2026-06-01T12:00:00.000Z",
      assertedAt: "2026-06-01T12:00:00.000Z",
      isTransitive: false,
      chainOfCustody: [{ at: "2026-06-01T12:00:00.000Z", by: "src_greynoise", action: "enriched" }],
      signal: "neutral",
    };
    expect(isEnrichmentEvidence(enriched)).toBe(true);
    expect(isEnrichmentSource(sources[0]!)).toBe(true);
  });

  it("lists contributing sources but excludes vendor enrichment APIs", () => {
    const evidence: Evidence[] = [
      {
        id: "ev_human",
        subjectId: "ind_1",
        subjectKind: "indicator",
        claimType: "human_analyst_assertion",
        claimValue: "Observed C2",
        sourceId: "src_analyst_priya",
        sourceConfidence: 0.9,
        observedAt: "2026-06-01T12:00:00.000Z",
        assertedAt: "2026-06-01T12:00:00.000Z",
        isTransitive: false,
        chainOfCustody: [{ at: "2026-06-01T12:00:00.000Z", by: "u_priya", action: "submitted" }],
        signal: "supporting",
      },
      {
        id: "ev_feed",
        subjectId: "ind_1",
        subjectKind: "indicator",
        claimType: "campaign_association",
        claimValue: "APT cluster",
        sourceId: "src_mandiant",
        sourceConfidence: 0.85,
        observedAt: "2026-06-01T12:00:00.000Z",
        assertedAt: "2026-06-01T12:00:00.000Z",
        isTransitive: false,
        chainOfCustody: [{ at: "2026-06-01T12:00:00.000Z", by: "src_mandiant", action: "ingested" }],
        signal: "supporting",
      },
      {
        id: "ev_vendor_enrich",
        subjectId: "ind_2",
        subjectKind: "indicator",
        claimType: "greynoise_classification",
        claimValue: "benign",
        sourceId: "src_greynoise",
        sourceConfidence: 0.9,
        observedAt: "2026-06-01T12:00:00.000Z",
        assertedAt: "2026-06-01T12:00:00.000Z",
        isTransitive: false,
        chainOfCustody: [{ at: "2026-06-01T12:00:00.000Z", by: "src_greynoise", action: "enriched" }],
        signal: "contradicting",
      },
    ];

    const listed = sourcesWithContributions(sources, evidence).map((s) => s.id);
    expect(listed).toContain("src_analyst_priya");
    expect(listed).toContain("src_mandiant");
    expect(listed).not.toContain("src_greynoise");
  });

  it("can filter to sources a specific user contributed", () => {
    const evidence: Evidence[] = [
      {
        id: "ev_human",
        subjectId: "ind_1",
        subjectKind: "indicator",
        claimType: "human_analyst_assertion",
        claimValue: "Observed C2",
        sourceId: "src_analyst_priya",
        sourceConfidence: 0.9,
        observedAt: "2026-06-01T12:00:00.000Z",
        assertedAt: "2026-06-01T12:00:00.000Z",
        isTransitive: false,
        chainOfCustody: [{ at: "2026-06-01T12:00:00.000Z", by: "u_priya", action: "submitted" }],
        signal: "supporting",
      },
      {
        id: "ev_feed",
        subjectId: "ind_1",
        subjectKind: "indicator",
        claimType: "campaign_association",
        claimValue: "APT cluster",
        sourceId: "src_mandiant",
        sourceConfidence: 0.85,
        observedAt: "2026-06-01T12:00:00.000Z",
        assertedAt: "2026-06-01T12:00:00.000Z",
        isTransitive: false,
        chainOfCustody: [{ at: "2026-06-01T12:00:00.000Z", by: "src_mandiant", action: "ingested" }],
        signal: "supporting",
      },
    ];

    const byUser = sourcesContributedByUser("u_priya", sources, evidence, [
      { id: "u_priya", fullName: "Priya", email: "p@x.com", role: "user", team: "CTI" },
    ]).map((s) => s.id);

    expect(byUser).toEqual(["src_analyst_priya"]);
  });
});
