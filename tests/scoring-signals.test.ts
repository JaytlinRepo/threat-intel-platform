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
  it("discounts vendor enrichment evidence in Layer 1 (full scope)", () => {
    const vendor = makeSource({ id: "src_greynoise", category: "vendor", reliability: 1 });
    const ev = makeEvidence({
      sourceId: vendor.id,
      claimType: "greynoise_classification",
      signal: "contradicting",
      chainOfCustody: [{ at: NOW.toISOString(), by: vendor.id, action: "enriched" }],
    });
    const factor = computeVerdict(makeIndicator(), [ev], { [vendor.id]: vendor }, NOW, {
      scoringScope: "full",
    }).decomposition.find((f) => f.claimType === "greynoise_classification")!;
    const recency = factor.recencyMultiplier;
    const rawWeight = 12 * vendor.reliability * recency * 1 * ev.sourceConfidence;
    expect(Math.abs(factor.contribution)).toBeCloseTo(rawWeight * VENDOR_EVIDENCE_WEIGHT, 4);
  });

  it("does not cap mass scanners when tenant telemetry supports threat (full scope)", () => {
    const siem = makeSource({ id: "src_internal_siem", category: "internal", reliability: 0.9 });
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
    const verdict = computeVerdict(indicator, evidence, sources, NOW, { scoringScope: "full" });
    expect(hasTenantThreatSignal(indicator, evidence, { [siem.id]: siem, src_a: sources.src_a })).toBe(true);
    expect(verdict.score).toBeGreaterThan(SCORE_MASS_SCANNER_CEILING);
    expect(verdict.assembly.massScannerCeiling).toBeNull();
  });

  it("does not treat vendor network telemetry as tenant threat", () => {
    const vt = makeSource({ id: "src_vt", category: "vendor" });
    const indicator = makeIndicator({ internalObservation: false });
    const evidence = [
      makeEvidence({
        id: "ev_vt_net",
        claimType: "network_telemetry",
        signal: "supporting",
        sourceId: vt.id,
        chainOfCustody: [{ at: NOW.toISOString(), by: vt.id, action: "enriched" }],
      }),
    ];
    expect(hasTenantThreatSignal(indicator, evidence, { [vt.id]: vt })).toBe(false);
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
