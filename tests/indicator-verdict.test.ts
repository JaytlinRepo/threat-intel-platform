import { describe, expect, it } from "vitest";
import {
  computeIndicatorVerdict,
  mergeEnrichmentForScoring,
  verdictChipPropsForIndicator,
  verdictPresentation,
} from "@/lib/indicator-verdict";
import { computeIndicatorRecommendation } from "@/lib/indicator-recommendation";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import { makeEvidence, makeIndicator, makeSource, NOW } from "./fixtures";

describe("verdictPresentation", () => {
  it("shows low severity for mass scanners without tenant sightings", () => {
    const indicator = makeIndicator({ isMassScanner: true, internalObservation: false });
    const verdict = computeIndicatorVerdict(indicator, [], { src_a: makeSource() }, null, NOW);
    const presentation = verdictPresentation(indicator, verdict, []);
    expect(presentation.severity).toBe("low");
    expect(presentation.bucketLabel).toBe("Low");
    expect(verdictChipPropsForIndicator(indicator, verdict, []).severity).toBe("low");
  });

  it("uses score bucket when tenant telemetry is present on a mass scanner", () => {
    const siem = makeSource({ id: "src_siem", category: "internal" });
    const indicator = makeIndicator({ isMassScanner: true, internalObservation: true });
    const evidence = [
      makeEvidence({
        claimType: "network_telemetry",
        signal: "supporting",
        sourceId: siem.id,
      }),
    ];
    const verdict = computeIndicatorVerdict(indicator, evidence, { [siem.id]: siem }, null, NOW);
    const presentation = verdictPresentation(indicator, verdict, evidence);
    expect(presentation.severity).not.toBe("low");
    expect(presentation.enforcementPosture).not.toBe("allow");
  });
});

describe("mergeEnrichmentForScoring", () => {
  it("appends vendor claims as scoring hints without dominating alone", () => {
    const indicator = makeIndicator({ type: "ip", value: "203.0.113.50", isMassScanner: false });
    const enrichment: EnrichmentResult = {
      indicatorType: "ip",
      indicatorValue: "203.0.113.50",
      sources: [],
      claims: [
        {
          externalId: "greynoise:community:203.0.113.50:2026-06-01T00:00:00.000Z",
          indicatorType: "ip",
          indicatorValue: "203.0.113.50",
          claimType: "greynoise_classification",
          claimSummary: "GreyNoise: benign mass scanner",
          sourceConfidence: 0.95,
          observedAt: NOW.toISOString(),
          assertedAt: NOW.toISOString(),
          signal: "contradicting",
          hints: { isMassScanner: true, tags: ["scanner"] },
        },
      ],
      filledClaimTypes: ["greynoise_classification"],
      durationMs: 12,
    };

    const merged = mergeEnrichmentForScoring(indicator, [], enrichment);
    expect(merged.indicator.isMassScanner).toBe(true);
    expect(merged.evidence).toHaveLength(1);

    const verdict = computeIndicatorVerdict(
      indicator,
      [],
      { src_greynoise: makeSource({ id: "src_greynoise", category: "vendor" }) },
      enrichment,
      NOW
    );
    expect(verdict.score).toBeLessThanOrEqual(350);
  });
});

describe("mass scanner recommendation sync", () => {
  it("allows with moderate confidence when only vendor enrichment is present", () => {
    const source = makeSource({ id: "src_greynoise", name: "GreyNoise", category: "vendor" });
    const indicator = makeIndicator({
      type: "ip",
      value: "64.62.197.1",
      isMassScanner: true,
      internalObservation: false,
      activityClass: "scanning",
    });
    const evidence = [
      makeEvidence({
        id: "ev_gn",
        claimType: "greynoise_classification",
        signal: "contradicting",
        sourceId: source.id,
        chainOfCustody: [{ at: NOW.toISOString(), by: source.id, action: "enriched" }],
      }),
    ];
    const verdict = computeIndicatorVerdict(indicator, evidence, { [source.id]: source }, null, NOW);
    const rec = computeIndicatorRecommendation(indicator, verdict, evidence, { [source.id]: source });

    expect(rec.action).toBe("allow");
    expect(rec.reasons[0]?.text).toContain("Vendor enrichment suggests internet noise");
    expect(rec.confidencePct).toBeLessThan(72);
    expect(rec.confidencePct).toBeGreaterThanOrEqual(35);
  });
});
