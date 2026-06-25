import { describe, expect, it } from "vitest";
import { computeVerdict, SCORE_MASS_SCANNER_CEILING } from "@/lib/scoring";
import {
  hasTenantThreatSignal,
  tenantVendorThreatConflict,
  VENDOR_EVIDENCE_WEIGHT,
} from "@/lib/scoring-signals";
import { computeIndicatorRecommendation } from "@/lib/indicator-recommendation";
import { makeEvidence, makeIndicator, makeSource, NOW } from "./fixtures";

describe("scoring signals", () => {
  it("discounts vendor enrichment evidence in Layer 1", () => {
    const vendor = makeSource({ id: "src_greynoise", category: "vendor", reliability: 1 });
    const ev = makeEvidence({
      sourceId: vendor.id,
      claimType: "greynoise_classification",
      signal: "contradicting",
      chainOfCustody: [{ at: NOW.toISOString(), by: vendor.id, action: "enriched" }],
    });
    const factor = computeVerdict(makeIndicator(), [ev], { [vendor.id]: vendor }, NOW)
      .decomposition.find((f) => f.claimType === "greynoise_classification")!;
    const recency = factor.recencyMultiplier;
    const rawWeight = 12 * vendor.reliability * recency * 1 * ev.sourceConfidence;
    expect(Math.abs(factor.contribution)).toBeCloseTo(rawWeight * VENDOR_EVIDENCE_WEIGHT, 4);
  });

  it("does not cap mass scanners when tenant telemetry supports threat", () => {
    const siem = makeSource({ id: "src_internal_siem", category: "detection_response", reliability: 0.9 });
    const indicator = makeIndicator({
      isMassScanner: true,
      internalObservation: true,
    });
    const evidence = [
      makeEvidence({
        id: "ev_telemetry",
        claimType: "network_telemetry",
        signal: "supporting",
        sourceId: siem.id,
      }),
      ...Array.from({ length: 8 }, (_, i) =>
        makeEvidence({
          id: `ev_${i}`,
          claimType: "human_analyst_assertion",
          signal: "supporting",
          sourceId: "src_a",
        })
      ),
    ];
    const sources = {
      [siem.id]: siem,
      src_a: makeSource({ id: "src_a", reliability: 1, independentDimension: "dim_a" }),
    };
    const verdict = computeVerdict(indicator, evidence, sources, NOW);
    expect(hasTenantThreatSignal(indicator, evidence)).toBe(true);
    expect(verdict.score).toBeGreaterThan(SCORE_MASS_SCANNER_CEILING);
    expect(verdict.assembly.massScannerCeiling).toBeNull();
  });

  it("recommends monitor when tenant sightings conflict with vendor benign", () => {
    const greynoise = makeSource({ id: "src_greynoise", name: "GreyNoise", category: "vendor" });
    const siem = makeSource({ id: "src_internal_siem", category: "detection_response" });
    const indicator = makeIndicator({
      isMassScanner: true,
      internalObservation: true,
      activityClass: "scanning",
    });
    const evidence = [
      makeEvidence({
        id: "ev_gn",
        claimType: "greynoise_classification",
        signal: "contradicting",
        sourceId: greynoise.id,
      }),
      makeEvidence({
        id: "ev_siem",
        claimType: "network_telemetry",
        signal: "supporting",
        sourceId: siem.id,
      }),
    ];
    expect(tenantVendorThreatConflict(indicator, evidence, { [greynoise.id]: greynoise, [siem.id]: siem })).toBe(
      true
    );
    const verdict = computeVerdict(indicator, evidence, { [greynoise.id]: greynoise, [siem.id]: siem }, NOW);
    const rec = computeIndicatorRecommendation(indicator, verdict, evidence, {
      [greynoise.id]: greynoise,
      [siem.id]: siem,
    });
    expect(rec.action).toBe("monitor");
    expect(rec.reasons.some((r) => r.id === "tenant-vendor-conflict")).toBe(true);
  });
});
