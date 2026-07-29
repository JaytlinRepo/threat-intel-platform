// Cross-dimension de-corroboration — two reputation feeds that trace to the SAME
// upstream reporting (declared via Source.agreementWith, the §4.2 correlation
// matrix) must count as one vote, not two. This is the third stacked denverite
// error: Google Threat Intel + ThreatConnect both citing one 2023 Gootloader
// report were counted as two independent corroborators. The fix wires the dormant
// agreementWith matrix into aggregation and discounts the weaker same-direction
// dimension by (1 − correlation). Gated to MALICIOUS dimensions only, so it can
// only ever lower a score — never lift a benign one.

import { describe, expect, it } from "vitest";
import { computeVerdict } from "@/lib/scoring";
import { makeEvidence, makeIndicator, makeSource, NOW } from "./fixtures";

// Two commercial feeds in DIFFERENT independence dimensions (so they are NOT
// collapsed by the within-dimension geometric discount) — the exact shape of the
// GTI/ThreatConnect (seed: Recorded Future / Mandiant) pair.
function rfSource(agree: Record<string, number>) {
  return makeSource({
    id: "src_rf",
    name: "Recorded Future",
    category: "feed",
    reliability: 0.81,
    independentDimension: "commercial_intel_a",
    agreementWith: agree,
  });
}
function mandiantSource(agree: Record<string, number>) {
  return makeSource({
    id: "src_mandiant",
    name: "Mandiant",
    category: "feed",
    reliability: 0.86,
    independentDimension: "commercial_intel_b",
    agreementWith: agree,
  });
}

function malEv(id: string, sourceId: string) {
  return makeEvidence({
    id,
    claimType: "reputation_assertion",
    signal: "supporting",
    sourceId,
    sourceConfidence: 0.8,
    claimValue: "flagged malicious",
    observedAt: "2026-05-10T00:00:00.000Z",
    assertedAt: "2026-05-10T00:00:00.000Z",
    subjectId: "ind_dc",
  });
}
function cleanEv(id: string, sourceId: string) {
  return makeEvidence({
    id,
    claimType: "reputation_assertion",
    signal: "contradicting",
    sourceId,
    sourceConfidence: 0.8,
    claimValue: "no detections",
    observedAt: "2026-05-10T00:00:00.000Z",
    assertedAt: "2026-05-10T00:00:00.000Z",
    subjectId: "ind_dc",
  });
}

const domain = makeIndicator({ id: "ind_dc", type: "domain", value: "example-corr.com" });
const evidence = [malEv("ev_rf", "src_rf"), malEv("ev_mandiant", "src_mandiant")];

describe("cross-dimension de-corroboration (agreementWith wiring)", () => {
  it("correlated malicious feeds are counted once — lower weightedTotal & score than if independent", () => {
    const correlated = {
      src_rf: rfSource({ src_mandiant: 0.4 }),
      src_mandiant: mandiantSource({ src_rf: 0.4 }),
    };
    const independent = {
      src_rf: rfSource({}),
      src_mandiant: mandiantSource({}),
    };
    const vc = computeVerdict(domain, evidence, correlated, NOW, { scoringScope: "external" });
    const vi = computeVerdict(domain, evidence, independent, NOW, { scoringScope: "external" });

    // The correlated pair contributes strictly less aggregate weight...
    expect(vc.aggregation.weightedTotal).toBeLessThan(vi.aggregation.weightedTotal);
    // ...and never scores higher than treating them as independent (safe direction).
    expect(vc.score).toBeLessThanOrEqual(vi.score);
    // Effective independent-observation count shrinks too.
    expect(vc.aggregation.effectiveN).toBeLessThan(vi.aggregation.effectiveN);
  });

  it("records the correlation discount (~0.4) on the weaker same-direction dimension", () => {
    const correlated = {
      src_rf: rfSource({ src_mandiant: 0.4 }),
      src_mandiant: mandiantSource({ src_rf: 0.4 }),
    };
    const vc = computeVerdict(domain, evidence, correlated, NOW, { scoringScope: "external" });
    const discounted = vc.aggregation.dimensions.filter(
      (d) => (d.correlationDiscount ?? 0) > 0
    );
    // Exactly one of the two correlated dimensions is discounted (the weaker); the
    // stronger is the full-weight anchor.
    expect(discounted).toHaveLength(1);
    expect(discounted[0].correlationDiscount).toBeCloseTo(0.4, 5);
  });

  it("uncorrelated malicious feeds are NOT discounted", () => {
    const independent = {
      src_rf: rfSource({}),
      src_mandiant: mandiantSource({}),
    };
    const vi = computeVerdict(domain, evidence, independent, NOW, { scoringScope: "external" });
    expect(vi.aggregation.dimensions.every((d) => (d.correlationDiscount ?? 0) === 0)).toBe(true);
  });

  it("clean-side correlation is untouched — de-corroboration never lifts a benign score", () => {
    const cleanEvidence = [cleanEv("ev_rf", "src_rf"), cleanEv("ev_mandiant", "src_mandiant")];
    const correlated = {
      src_rf: rfSource({ src_mandiant: 0.4 }),
      src_mandiant: mandiantSource({ src_rf: 0.4 }),
    };
    const independent = {
      src_rf: rfSource({}),
      src_mandiant: mandiantSource({}),
    };
    const vc = computeVerdict(domain, cleanEvidence, correlated, NOW, { scoringScope: "external" });
    const vi = computeVerdict(domain, cleanEvidence, independent, NOW, { scoringScope: "external" });
    // No malicious-direction dimension → no discount applied at all.
    expect(vc.aggregation.dimensions.every((d) => (d.correlationDiscount ?? 0) === 0)).toBe(true);
    // Score identical to the independent read — the clean corroboration is intact.
    expect(vc.score).toBe(vi.score);
    expect(vc.aggregation.weightedTotal).toBe(vi.aggregation.weightedTotal);
  });

  it("is deterministic", () => {
    const correlated = {
      src_rf: rfSource({ src_mandiant: 0.4 }),
      src_mandiant: mandiantSource({ src_rf: 0.4 }),
    };
    const a = computeVerdict(domain, evidence, correlated, NOW, { scoringScope: "external" });
    const b = computeVerdict(domain, evidence, correlated, NOW, { scoringScope: "external" });
    expect(a.score).toBe(b.score);
    expect(a.aggregation.weightedTotal).toBe(b.aggregation.weightedTotal);
  });
});
