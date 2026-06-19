import { describe, expect, it } from "vitest";
import { buildIndicatorIntelProfile } from "@/lib/indicator-intel-profile";
import { buildIndicatorOpenContext } from "@/lib/indicator-open-context";
import type { Indicator, Verdict } from "@/lib/types";

const baseIndicator: Indicator = {
  id: "ind1",
  type: "ip",
  value: "203.0.113.7",
  state: "published",
  activityClass: "c2",
  threatGroupIds: [],
  campaignIds: [],
  tags: [],
  createdAt: "2026-01-01T00:00:00.000Z",
  submittedBy: "u1",
  internalObservation: false,
};

const baseVerdict = {
  score: 72,
  uncertaintyLow: 60,
  uncertaintyHigh: 84,
  completeness: 0.8,
  flaggedLowConfidence: false,
  assembly: { internalObservationBonus: 0, massScannerCeiling: null },
  aggregation: { disagreement: 0.1, effectiveN: 2 },
  decomposition: [],
} as Verdict;

describe("buildIndicatorIntelProfile", () => {
  it("deduplicates vendor snapshots and omits raw enrichment lines from brief", () => {
    const openContext = buildIndicatorOpenContext({
      indicator: baseIndicator,
      verdict: baseVerdict,
      evidence: [],
      sources: {},
      threatGroups: [],
      campaigns: [],
      cases: [],
      memberClusters: [],
      discoveredAssociations: [],
      intelligenceRequirements: [],
      related: null,
      sourceAgreement: { supporting: 0, contradicting: 0, neutral: 0, total: 0 },
    });

    const profile = buildIndicatorIntelProfile({
      openContext,
      enrichment: null,
      abuseipdbContext: {
        abuseConfidenceScore: 87,
        totalReports: 12,
        categorySummary: [{ id: 18, name: "Brute-Force", count: 2 }],
        reports: [],
      },
    });

    expect(profile.external.snapshots).toHaveLength(1);
    expect(profile.external.snapshots[0].name).toBe("AbuseIPDB");
    expect(profile.external.snapshots[0].summary).toContain("87% abuse confidence");
    expect(profile.assessment.headline).toBe(openContext.headline);
  });
});
