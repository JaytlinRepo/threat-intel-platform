import { describe, expect, it } from "vitest";
import { buildIndicatorBriefToolContext } from "@/lib/indicator-brief-context";
import { buildIndicatorIntelProfile } from "@/lib/indicator-intel-profile";
import { buildIndicatorOpenContext } from "@/lib/indicator-open-context";
import { computeIndicatorRecommendation } from "@/lib/indicator-recommendation";
import { correlateIndicatorToAssets } from "@/lib/org-context";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { Indicator, Verdict } from "@/lib/types";
import {
  buildVendorEnrichmentBriefFacts,
  shodanGuiUrl,
} from "@/lib/vendor-enrichment-brief";

const indicator: Indicator = {
  id: "ind1",
  type: "ip",
  value: "203.0.113.50",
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

const verdict = {
  score: 80,
  uncertaintyLow: 70,
  uncertaintyHigh: 90,
  completeness: 0.85,
  flaggedLowConfidence: false,
  assembly: { internalObservationBonus: 0, hashVendorConsensusBonus: 0, massScannerCeiling: null },
  aggregation: { disagreement: 0.1, effectiveN: 2 },
  decomposition: [],
  indicatorId: "ind1",
  computedAt: "2026-01-01T00:00:00.000Z",
  modelVersion: "1",
} as Verdict;

describe("vendor enrichment brief", () => {
  it("builds Shodan GUI links", () => {
    expect(shodanGuiUrl("203.0.113.50")).toBe("https://www.shodan.io/host/203.0.113.50");
  });

  it("passes structured vendor facts to the brief agent context", () => {
    const enrichment: EnrichmentResult = {
      indicatorType: "ip",
      indicatorValue: indicator.value,
      durationMs: 12,
      filledClaimTypes: ["network_telemetry"],
      claims: [],
      sources: [
        {
          kind: "shodan",
          displayName: "Shodan",
          vendor: "Shodan",
          status: "success",
          claims: [
            {
              externalId: "shodan:203.0.113.50:2026-06-01",
              indicatorType: "ip",
              indicatorValue: indicator.value,
              claimType: "network_telemetry",
              claimSummary: "Shodan: Example ISP · open ports 443, 22",
              sourceConfidence: 0.6,
              observedAt: "2026-06-01T00:00:00.000Z",
              assertedAt: "2026-06-01T00:00:00.000Z",
              signal: "neutral",
            },
          ],
        },
      ],
    };

    const facts = buildVendorEnrichmentBriefFacts(enrichment, "ip", indicator.value);
    expect(facts[0]?.vendor).toBe("Shodan");
    expect(facts[0]?.sourceHref).toContain("shodan.io/host");

    const openContext = buildIndicatorOpenContext({
      indicator,
      verdict,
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
    const intelProfile = buildIndicatorIntelProfile({
      openContext,
      indicatorType: indicator.type,
      indicatorValue: indicator.value,
      enrichment,
    });
    const orgContext = correlateIndicatorToAssets(indicator, []);
    const recommendation = computeIndicatorRecommendation(
      indicator,
      verdict,
      [],
      {},
      orgContext
    );
    const ctx = buildIndicatorBriefToolContext({
      indicator,
      intelProfile,
      recommendation,
      orgContext,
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
      evidence: [],
      sources: {},
      threatGroups: [],
    });

    expect(ctx.vendorEnrichmentFacts).toHaveLength(1);
    expect(ctx.sourceLinks.some((l) => l.name === "Shodan")).toBe(true);
  });
});
