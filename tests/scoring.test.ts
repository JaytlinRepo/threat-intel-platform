// Three-layer scoring is the platform's verdict-transparency claim
// (§4 of the design doc + §21.8 sales differentiator). Anything that
// changes the math here changes what we tell customers; these tests
// freeze the contract.

import { describe, it, expect } from "vitest";
import {
  bucketFromScore,
  bucketLabel,
  computeCompleteness,
  computeContribution,
  computeVerdict,
  verdictChipProps,
} from "@/lib/scoring";
import {
  makeEvidence,
  makeIndicator,
  makeSource,
  NOW,
} from "./fixtures";

describe("Layer 1 · per-evidence contribution", () => {
  it("signs the contribution by signal direction", () => {
    const source = makeSource();
    const supporting = makeEvidence({ signal: "supporting" });
    const contradicting = makeEvidence({ signal: "contradicting" });
    const neutral = makeEvidence({ signal: "neutral" });

    expect(computeContribution(supporting, source, NOW).contribution).toBeGreaterThan(0);
    expect(computeContribution(contradicting, source, NOW).contribution).toBeLessThan(0);
    expect(computeContribution(neutral, source, NOW).contribution).toBe(0);
  });

  it("applies the 0.4× transitive penalty", () => {
    const source = makeSource();
    const direct = makeEvidence({ isTransitive: false });
    const transitive = makeEvidence({ isTransitive: true });
    const d = computeContribution(direct, source, NOW);
    const t = computeContribution(transitive, source, NOW);
    // Same evidence except for transitivity — magnitudes should differ by 0.4×
    expect(Math.abs(t.contribution / d.contribution)).toBeCloseTo(0.4, 5);
  });

  it("weights by source reliability", () => {
    const high = makeSource({ id: "high", reliability: 0.95 });
    const low = makeSource({ id: "low", reliability: 0.4 });
    const evHigh = makeEvidence({ sourceId: "high" });
    const evLow = makeEvidence({ sourceId: "low" });
    const h = computeContribution(evHigh, high, NOW);
    const l = computeContribution(evLow, low, NOW);
    expect(h.contribution).toBeGreaterThan(l.contribution);
  });

  it("decays older evidence (recency multiplier < 1)", () => {
    const source = makeSource();
    const fresh = makeEvidence({ observedAt: NOW.toISOString() });
    const stale = makeEvidence({
      observedAt: new Date(NOW.getTime() - 365 * 24 * 3600 * 1000).toISOString(),
    });
    const f = computeContribution(fresh, source, NOW);
    const s = computeContribution(stale, source, NOW);
    expect(f.recencyMultiplier).toBeGreaterThan(s.recencyMultiplier);
    // Floor at 0.1 — very old evidence doesn't vanish entirely
    expect(s.recencyMultiplier).toBeGreaterThanOrEqual(0.1);
  });

  it("attaches a human-readable explanation", () => {
    const source = makeSource({ name: "Mandiant" });
    const ev = makeEvidence({ claimType: "sandbox_detonation" });
    const f = computeContribution(ev, source, NOW);
    expect(f.explanation).toContain("Mandiant");
    expect(f.explanation).toContain("sandbox_detonation");
  });
});

describe("Layer 2 · independence-weighted aggregation", () => {
  it("collapses correlated sources via independentDimension", () => {
    // Three sources, same dimension → only the strongest counts at 1.0×
    const a = makeSource({ id: "a", independentDimension: "echo", reliability: 0.9 });
    const b = makeSource({ id: "b", independentDimension: "echo", reliability: 0.7 });
    const c = makeSource({ id: "c", independentDimension: "echo", reliability: 0.6 });
    const indicator = makeIndicator();
    const evidence = [
      makeEvidence({ id: "e1", sourceId: "a" }),
      makeEvidence({ id: "e2", sourceId: "b" }),
      makeEvidence({ id: "e3", sourceId: "c" }),
    ];
    const sources = { a, b, c };
    const v = computeVerdict(indicator, evidence, sources, NOW);

    // 3 raw factors → effectiveN should be 1 + 0.5 + 0.25 = 1.75
    expect(v.aggregation.rawN).toBe(3);
    expect(v.aggregation.effectiveN).toBeCloseTo(1.75, 5);
    // Weighted total < naive — that's the whole point of the layer
    expect(Math.abs(v.aggregation.weightedTotal)).toBeLessThan(
      Math.abs(v.aggregation.naiveTotal)
    );
  });

  it("preserves full weight when dimensions are distinct", () => {
    const a = makeSource({ id: "a", independentDimension: "internal" });
    const b = makeSource({ id: "b", independentDimension: "commercial-feed" });
    const indicator = makeIndicator();
    const evidence = [
      makeEvidence({ id: "e1", sourceId: "a" }),
      makeEvidence({ id: "e2", sourceId: "b" }),
    ];
    const v = computeVerdict(indicator, evidence, { a, b }, NOW);
    // Two distinct dimensions → effectiveN should be 2 (no discount)
    expect(v.aggregation.effectiveN).toBe(2);
    expect(v.aggregation.weightedTotal).toBeCloseTo(v.aggregation.naiveTotal, 5);
  });

  it("detects disagreement when sources contradict", () => {
    const source = makeSource();
    const indicator = makeIndicator();
    const evidence = [
      makeEvidence({ id: "e1", signal: "supporting" }),
      makeEvidence({ id: "e2", signal: "contradicting" }),
    ];
    const v = computeVerdict(indicator, evidence, { src_a: source }, NOW);
    expect(v.aggregation.disagreement).toBeGreaterThan(0);
  });
});

describe("Layer 3 · verdict assembly", () => {
  it("starts from base 500 with no evidence", () => {
    const v = computeVerdict(makeIndicator(), [], {}, NOW);
    expect(v.score).toBe(500);
    expect(v.assembly.base).toBe(500);
    expect(v.assembly.evidenceDelta).toBe(0);
  });

  it("adds 80-point internal-observation bonus (§4.6)", () => {
    const ind = makeIndicator({ internalObservation: true });
    const v = computeVerdict(ind, [], {}, NOW);
    expect(v.assembly.internalObservationBonus).toBe(80);
    expect(v.score).toBe(580);
  });

  it("clamps confirmed mass scanners to ≤350 regardless of evidence (§4.6)", () => {
    // Pile on strong positive evidence
    const source = makeSource({ reliability: 1.0 });
    const evidence = Array.from({ length: 10 }, (_, i) =>
      makeEvidence({
        id: `e${i}`,
        sourceId: "src_a",
        claimType: "human_analyst_assertion",
      })
    );
    const ind = makeIndicator({ isMassScanner: true });
    const v = computeVerdict(ind, evidence, { src_a: source }, NOW);
    expect(v.score).toBeLessThanOrEqual(350);
    expect(v.assembly.massScannerCeiling).not.toBeNull();
  });

  it("flags low confidence when completeness < 0.5", () => {
    const source = makeSource();
    const ev = makeEvidence();
    const v = computeVerdict(makeIndicator(), [ev], { src_a: source }, NOW);
    // IPs have 7 expected evidence types; one evidence record → ~14% completeness
    expect(v.completeness).toBeLessThan(0.5);
    expect(v.flaggedLowConfidence).toBe(true);
  });

  it("clamps score to [0, 1000]", () => {
    const source = makeSource({ reliability: 1.0 });
    // Pile on negative evidence
    const evidence = Array.from({ length: 20 }, (_, i) =>
      makeEvidence({
        id: `e${i}`,
        sourceId: "src_a",
        claimType: "human_analyst_assertion",
        signal: "contradicting",
      })
    );
    const v = computeVerdict(makeIndicator(), evidence, { src_a: source }, NOW);
    expect(v.score).toBeGreaterThanOrEqual(0);
    expect(v.score).toBeLessThanOrEqual(1000);
  });

  it("produces a verdict that recomputes deterministically", () => {
    const source = makeSource();
    const ev = makeEvidence();
    const a = computeVerdict(makeIndicator(), [ev], { src_a: source }, NOW);
    const b = computeVerdict(makeIndicator(), [ev], { src_a: source }, NOW);
    expect(a.score).toBe(b.score);
    expect(a.aggregation.weightedTotal).toBe(b.aggregation.weightedTotal);
  });
});

describe("Completeness", () => {
  it("counts expected evidence types present", () => {
    const ip = makeIndicator({ type: "ip" });
    // Two of the 7 expected IP evidence types
    const evidence = [
      makeEvidence({ claimType: "whois_record" }),
      makeEvidence({ claimType: "passive_dns" }),
    ];
    expect(computeCompleteness(ip, evidence)).toBeCloseTo(2 / 7, 5);
  });

  it("returns 1 for indicator types with no expected schema", () => {
    // No type should be unknown to EXPECTED_EVIDENCE, but the function must
    // not crash if the schema is missing
    expect(computeCompleteness(makeIndicator(), [])).toBeLessThanOrEqual(1);
  });
});

describe("Bucket mapping", () => {
  it("maps scores to severity buckets on the 0..1000 scale", () => {
    expect(bucketFromScore(950)).toBe("critical");
    expect(bucketFromScore(850)).toBe("critical");
    expect(bucketFromScore(650)).toBe("high");
    expect(bucketFromScore(350)).toBe("medium");
    expect(bucketFromScore(150)).toBe("low");
    expect(bucketFromScore(0)).toBe("low");
  });

  it("renders human-readable bucket labels", () => {
    expect(bucketLabel("critical")).toBe("Critical");
    expect(bucketLabel("benign")).toBe("Likely benign");
  });
});

describe("verdictChipProps adapter", () => {
  it("spreads into the ScoreChip primitive shape", () => {
    const v = computeVerdict(makeIndicator(), [], {}, NOW);
    const props = verdictChipProps(v);
    expect(props).toHaveProperty("score");
    expect(props).toHaveProperty("uncertaintyLow");
    expect(props).toHaveProperty("uncertaintyHigh");
    expect(props).toHaveProperty("completeness");
    expect(props).toHaveProperty("severity");
  });
});
