import { describe, expect, it } from "vitest";
import { buildMorningBrief, priorityHeadline } from "@/lib/morning-brief";
import { computeIndicatorRecommendation } from "@/lib/indicator-recommendation";
import { correlateIndicatorToAssets } from "@/lib/org-context";
import { seedTenantAssets } from "@/lib/seed-org-assets";
import { computeRelevance } from "@/lib/relevance";
import { computeVerdict } from "@/lib/scoring";
import { makeEvidence, makeIndicator, makeSource, NOW } from "./fixtures";

describe("buildMorningBrief", () => {
  it("returns up to three ranked priorities with recommendations", () => {
    const source = makeSource();
    const sources = { [source.id]: source };
    const indicators = [
      makeIndicator({ id: "ind_a", value: "203.0.113.1", activityClass: "c2", internalObservation: true }),
      makeIndicator({ id: "ind_b", value: "203.0.113.2", activityClass: "scanning" }),
      makeIndicator({ id: "ind_c", value: "203.0.113.3", activityClass: "phishing_infrastructure" }),
      makeIndicator({ id: "ind_d", value: "203.0.113.4", activityClass: "malware_distribution" }),
    ];
    const evidence = indicators.flatMap((ind) => [
      makeEvidence({
        id: `ev_${ind.id}`,
        subjectId: ind.id,
        claimType: "sandbox_detonation",
        sourceId: source.id,
      }),
    ]);

    const ranked = indicators
      .map((i) => {
        const ev = evidence.filter((e) => e.subjectId === i.id);
        const verdict = computeVerdict(i, ev, sources, NOW);
        const relevance = computeRelevance({
          indicator: i,
          verdict,
          activeIRs: [],
          analyst: { id: "u_test" } as never,
          irMatches: [],
          assetCriticality: 0.5,
          threatGroupFit: 0.2,
          sourceAgreement: 0.6,
        });
        return { i, verdict, relevance };
      })
      .sort((a, b) => b.relevance.total - a.relevance.total);

    const brief = buildMorningBrief(
      ranked,
      evidence,
      sources,
      [],
      seedTenantAssets,
      [],
      [],
      indicators,
      3
    );
    expect(brief).toHaveLength(3);
    expect(brief[0].rank).toBe(1);
    expect(brief[0].recommendation.actionLabel).toBeTruthy();
    expect(brief[0].headline.length).toBeGreaterThan(0);
  });
});

describe("priorityHeadline", () => {
  it("calls out production observation for block recommendations", () => {
    const indicator = makeIndicator({ internalObservation: true, activityClass: "c2" });
    const source = makeSource();
    const evidence = [makeEvidence({ sourceId: source.id })];
    const verdict = computeVerdict(indicator, evidence, { [source.id]: source }, NOW, {
      scoringScope: "full",
    });
    const rec = computeIndicatorRecommendation(indicator, verdict, evidence, { [source.id]: source });
    const orgContext = correlateIndicatorToAssets(indicator, seedTenantAssets);
    const headline = priorityHeadline(indicator, rec, [], orgContext);
    expect(headline).toContain("production");
  });
});
