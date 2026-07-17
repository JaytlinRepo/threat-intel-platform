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
  sensitivity: "TLP:GREEN",
  isMassScanner: false,
};

const baseVerdict = {
  score: 72,
  uncertaintyLow: 60,
  uncertaintyHigh: 84,
  completeness: 0.8,
  flaggedLowConfidence: false,
  assembly: { internalObservationBonus: 0, hashVendorConsensusBonus: 0, massScannerCeiling: null },
  aggregation: { disagreement: 0.1, effectiveN: 2 },
  decomposition: [],
  indicatorId: "ind1",
  computedAt: "2026-01-01T00:00:00.000Z",
  modelVersion: "1",
} as Verdict;

describe("buildIndicatorIntelProfile", () => {
  it("builds unified bullets with external source links", () => {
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
      sourceAgreement: {
        supporting: 0,
        contradicting: 0,
        neutral: 0,
        total: 0,
        supportingNames: [],
        contradictingNames: [],
        neutralNames: [],
        stances: [],
        maliciousWeight: 0,
        benignWeight: 0,
        strongMalicious: 0,
        strongBenign: 0,
        lean: "inconclusive",
      },
    });

    const profile = buildIndicatorIntelProfile({
      openContext,
      indicatorType: baseIndicator.type,
      indicatorValue: baseIndicator.value,
      enrichment: null,
      abuseipdbContext: {
        abuseConfidenceScore: 87,
        totalReports: 12,
        categorySummary: [{ id: 18, name: "Brute-Force", count: 2 }],
        reports: [],
      },
    });

    expect(profile.external.bullets[0]).toContain("87% AbuseIPDB confidence");
    expect(profile.external.sourceLinks[0]?.href).toBe(
      "https://www.abuseipdb.com/check/203.0.113.7"
    );
    expect(profile.unifiedBullets.length).toBeGreaterThanOrEqual(profile.external.bullets.length);
    expect(profile.assessment.headline).toBe(openContext.headline);
  });
});
