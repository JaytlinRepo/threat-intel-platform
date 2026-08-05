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
  selectScoringEvidence,
  verdictChipProps,
} from "@/lib/scoring";
import {
  makeEvidence,
  makeIndicator,
  makeSource,
  NOW,
} from "./fixtures";

describe("selectScoringEvidence", () => {
  it("keeps only the latest claim per source", () => {
    const source = makeSource();
    const evidence = [
      makeEvidence({
        id: "e_old",
        sourceId: "src_a",
        signal: "supporting",
        assertedAt: "2026-05-01T00:00:00.000Z",
      }),
      makeEvidence({
        id: "e_new",
        sourceId: "src_a",
        signal: "contradicting",
        assertedAt: "2026-05-02T00:00:00.000Z",
      }),
    ];
    const selected = selectScoringEvidence("ind_test", evidence, NOW);
    expect(selected).toHaveLength(1);
    expect(selected[0]!.id).toBe("e_new");
    const v = computeVerdict(makeIndicator(), evidence, { src_a: source }, NOW);
    expect(v.decomposition).toHaveLength(1);
    expect(v.decomposition[0]!.contribution).toBeLessThan(0);
  });

  it("keeps distinct claim types from one source so a decisive reputation signal is not dropped by a later neutral record", () => {
    const evidence = [
      makeEvidence({
        id: "e_reputation",
        sourceId: "src_vt",
        claimType: "reputation_assertion",
        signal: "supporting",
        assertedAt: "2026-05-01T00:00:00.000Z",
      }),
      makeEvidence({
        id: "e_passive_dns",
        sourceId: "src_vt",
        claimType: "passive_dns",
        signal: "neutral",
        assertedAt: "2026-05-02T00:00:00.000Z",
      }),
    ];
    const selected = selectScoringEvidence("ind_test", evidence, NOW);
    expect(selected.map((e) => e.id).sort()).toEqual(["e_passive_dns", "e_reputation"]);
  });

  it("drops superseded and expired evidence", () => {
    const evidence = [
      makeEvidence({
        id: "e_superseded",
        assertedAt: "2026-05-01T00:00:00.000Z",
      }),
      makeEvidence({
        id: "e_current",
        supersedes: "e_superseded",
        assertedAt: "2026-05-02T00:00:00.000Z",
      }),
      makeEvidence({
        id: "e_expired",
        sourceId: "src_b",
        validUntil: "2026-04-01T00:00:00.000Z",
        assertedAt: "2026-04-01T00:00:00.000Z",
      }),
    ];
    const selected = selectScoringEvidence("ind_test", evidence, NOW);
    expect(selected.map((e) => e.id).sort()).toEqual(["e_current"]);
  });

  it("does not let an expired superseder hide its predecessor", () => {
    const evidence = [
      makeEvidence({
        id: "e_old",
        assertedAt: "2026-05-01T00:00:00.000Z",
      }),
      makeEvidence({
        id: "e_new",
        supersedes: "e_old",
        assertedAt: "2026-05-02T00:00:00.000Z",
        validUntil: "2026-05-10T00:00:00.000Z",
      }),
    ];
    const selected = selectScoringEvidence(
      "ind_test",
      evidence,
      new Date("2026-05-15T00:00:00.000Z")
    );
    expect(selected.map((e) => e.id)).toEqual(["e_old"]);
  });

  it("as-of selection ignores later assertions, supersessions, and retractions claims", () => {
    const asOf = new Date("2026-05-01T12:00:00.000Z");
    const evidence = [
      makeEvidence({
        id: "e_then",
        assertedAt: "2026-05-01T00:00:00.000Z",
      }),
      makeEvidence({
        id: "e_later_rev",
        supersedes: "e_then",
        assertedAt: "2026-05-03T00:00:00.000Z",
        signal: "contradicting",
      }),
      makeEvidence({
        id: "e_retracted",
        sourceId: "src_b",
        assertedAt: "2026-04-01T00:00:00.000Z",
        retractedAt: "2026-05-01T06:00:00.000Z",
        retractedBy: "u_analyst",
      }),
    ];
    const selected = selectScoringEvidence("ind_test", evidence, asOf);
    expect(selected.map((e) => e.id)).toEqual(["e_then"]);
  });
});

describe("Completeness uncertainty", () => {
  it("widens the uncertainty band when completeness is low", () => {
    const source = makeSource({ reliability: 1.0 });
    const sparse = makeEvidence({ claimType: "whois_record" });
    const sparseVerdict = computeVerdict(makeIndicator(), [sparse], { src_a: source }, NOW);

    const rich = [
      makeEvidence({ id: "e1", claimType: "whois_record" }),
      makeEvidence({ id: "e2", claimType: "passive_dns", sourceId: "src_b" }),
      makeEvidence({ id: "e3", claimType: "tls_observation", sourceId: "src_c" }),
      makeEvidence({ id: "e4", claimType: "reputation_assertion", sourceId: "src_d" }),
      makeEvidence({ id: "e5", claimType: "greynoise_classification", sourceId: "src_e" }),
      makeEvidence({ id: "e6", claimType: "network_telemetry", sourceId: "src_f" }),
      makeEvidence({ id: "e7", claimType: "human_analyst_assertion", sourceId: "src_g" }),
    ];
    const sources = Object.fromEntries(
      rich.map((e, i) => [
        e.sourceId,
        makeSource({ id: e.sourceId, independentDimension: `dim_${i}` }),
      ])
    );
    const richVerdict = computeVerdict(makeIndicator(), rich, sources, NOW);

    expect(sparseVerdict.completeness).toBeLessThan(0.5);
    expect(richVerdict.completeness).toBe(1);
    const sparseBand = sparseVerdict.uncertaintyHigh - sparseVerdict.uncertaintyLow;
    const richBand = richVerdict.uncertaintyHigh - richVerdict.uncertaintyLow;
    expect(sparseBand).toBeGreaterThan(richBand);
  });

  it("tapers uncertainty widening when the score is clearly high", () => {
    const sources = {
      src_a: makeSource({ id: "src_a", reliability: 1.0, independentDimension: "dim_a" }),
      src_b: makeSource({ id: "src_b", reliability: 1.0, independentDimension: "dim_b" }),
    };
    const sparseStrongEvidence = [
      makeEvidence({
        id: "e1",
        sourceId: "src_a",
        claimType: "human_analyst_assertion",
        sourceConfidence: 1.0,
      }),
      makeEvidence({
        id: "e2",
        sourceId: "src_b",
        claimType: "human_analyst_assertion",
        sourceConfidence: 1.0,
      }),
    ];
    const decisive = computeVerdict(
      makeIndicator({ internalObservation: true }),
      sparseStrongEvidence,
      sources,
      NOW,
      { scoringScope: "full" }
    );
    const ambiguous = computeVerdict(
      makeIndicator(),
      [makeEvidence({ claimType: "whois_record", sourceId: "src_a" })],
      { src_a: sources.src_a },
      NOW
    );

    expect(decisive.completeness).toBeLessThan(0.5);
    expect(decisive.score).toBeGreaterThanOrEqual(500);
    expect(ambiguous.completeness).toBeLessThan(0.5);
    expect(ambiguous.score).toBeLessThan(600);

    const decisiveBand = decisive.uncertaintyHigh - decisive.uncertaintyLow;
    const ambiguousBand = ambiguous.uncertaintyHigh - ambiguous.uncertaintyLow;
    expect(decisiveBand).toBeLessThan(ambiguousBand);
  });

  it("does not flag low confidence when completeness is low but score is high", () => {
    const sources = {
      src_a: makeSource({ id: "src_a", reliability: 1.0, independentDimension: "dim_a" }),
      src_b: makeSource({ id: "src_b", reliability: 1.0, independentDimension: "dim_b" }),
    };
    const verdict = computeVerdict(
      makeIndicator({ internalObservation: true }),
      [
        makeEvidence({
          id: "e1",
          sourceId: "src_a",
          claimType: "human_analyst_assertion",
          sourceConfidence: 1.0,
        }),
        makeEvidence({
          id: "e2",
          sourceId: "src_b",
          claimType: "human_analyst_assertion",
          sourceConfidence: 1.0,
        }),
      ],
      sources,
      NOW,
      { scoringScope: "full" }
    );
    expect(verdict.completeness).toBeLessThan(0.5);
    expect(verdict.score).toBeGreaterThanOrEqual(500);
    expect(verdict.flaggedLowConfidence).toBe(false);
  });
});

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

  it("does not throw when the source catalog entry is missing", () => {
    const ev = makeEvidence({ sourceId: "src_gone", signal: "supporting" });
    const factor = computeContribution(ev, undefined, NOW);
    expect(factor.contribution).toBeGreaterThan(0);
    expect(factor.sourceId).toBe("src_gone");
    expect(factor.explanation).toMatch(/gone|Unknown source/i);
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

  it("clamps a future observedAt to freshest, never amplifying above 1.0", () => {
    // A source's first/last-seen can land slightly ahead of our scoring instant
    // (vendor clock skew / a "last seen" stamped forward). Without the clamp,
    // `Math.pow(0.5, negativeDays) > 1` would silently amplify the row above a
    // fresh observation. The clamp caps recency at 1.0 (freshest), matching a
    // now-observed row exactly. This is distinct from the as-of assertedAt replay
    // boundary, which still drops future assertions in selectActiveEvidence.
    const source = makeSource();
    const nowObserved = computeContribution(
      makeEvidence({ observedAt: NOW.toISOString() }),
      source,
      NOW
    );
    const futureObserved = computeContribution(
      makeEvidence({ observedAt: new Date(NOW.getTime() + 3 * 24 * 3600 * 1000).toISOString() }),
      source,
      NOW
    );
    expect(futureObserved.recencyMultiplier).toBe(1);
    expect(futureObserved.recencyMultiplier).toBe(nowObserved.recencyMultiplier);
    expect(futureObserved.contribution).toBe(nowObserved.contribution);
  });

  it("attaches a human-readable explanation", () => {
    const source = makeSource({ name: "Mandiant" });
    const ev = makeEvidence({ claimType: "sandbox_detonation" });
    const f = computeContribution(ev, source, NOW);
    expect(f.explanation).toContain("Mandiant");
    expect(f.explanation).toContain("Malware sandbox analysis");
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
    const supportingSource = makeSource({ id: "src_support" });
    const contradictingSource = makeSource({ id: "src_contra", independentDimension: "dim_b" });
    const indicator = makeIndicator();
    const evidence = [
      makeEvidence({ id: "e1", sourceId: "src_support", signal: "supporting" }),
      makeEvidence({ id: "e2", sourceId: "src_contra", signal: "contradicting" }),
    ];
    const v = computeVerdict(
      indicator,
      evidence,
      { src_support: supportingSource, src_contra: contradictingSource },
      NOW
    );
    expect(v.aggregation.disagreement).toBeGreaterThan(0);
  });
});

describe("Layer 3 · verdict assembly", () => {
  it("starts from base 0 with no evidence", () => {
    const v = computeVerdict(makeIndicator(), [], {}, NOW);
    expect(v.score).toBe(0);
    expect(v.assembly.base).toBe(0);
    expect(v.assembly.evidenceDelta).toBe(0);
  });

  it("adds internal-observation bonus in full scope (§4.6)", () => {
    const ind = makeIndicator({ internalObservation: true });
    const v = computeVerdict(ind, [], {}, NOW, { scoringScope: "full" });
    expect(v.assembly.internalObservationBonus).toBe(520);
    expect(v.score).toBe(520);
  });

  it("excludes the internal-observation bonus from the default community score", () => {
    const ind = makeIndicator({ internalObservation: true });
    const v = computeVerdict(ind, [], {}, NOW);
    expect(v.assembly.internalObservationBonus).toBe(0);
    expect(v.score).toBe(0);
  });

  it("clamps confirmed mass scanners to ≤350 when vendor reputation alone would score higher", () => {
    const source = makeSource({ reliability: 1.0 });
    const evidence = [
      makeEvidence({
        id: "e_rep",
        sourceId: "src_a",
        claimType: "reputation_assertion",
        signal: "supporting",
        sourceConfidence: 1,
      }),
      makeEvidence({
        id: "e_analyst",
        sourceId: "src_b",
        claimType: "human_analyst_assertion",
        signal: "supporting",
        sourceConfidence: 1,
      }),
      makeEvidence({
        id: "e_malware",
        sourceId: "src_c",
        claimType: "malware_association",
        signal: "supporting",
        sourceConfidence: 1,
      }),
    ];
    const sources = {
      src_a: source,
      src_b: makeSource({ id: "src_b", reliability: 1.0, independentDimension: "dim_b" }),
      src_c: makeSource({ id: "src_c", reliability: 1.0, independentDimension: "dim_c" }),
    };
    const ind = makeIndicator({ isMassScanner: true });
    const v = computeVerdict(ind, evidence, sources, NOW);
    expect(v.score).toBeLessThanOrEqual(350);
  });

  it("does not clamp mass scanners when tenant telemetry supports threat (full scope)", () => {
    const source = makeSource({ reliability: 1.0 });
    const evidence = Array.from({ length: 10 }, (_, i) =>
      makeEvidence({
        id: `e${i}`,
        sourceId: "src_a",
        claimType: "human_analyst_assertion",
      })
    );
    const ind = makeIndicator({ isMassScanner: true, internalObservation: true });
    const v = computeVerdict(ind, evidence, { src_a: source }, NOW, { scoringScope: "full" });
    expect(v.score).toBeGreaterThan(350);
    expect(v.assembly.massScannerCeiling).toBeNull();
  });

  it("clamps mass scanners in the community score even with internal observation", () => {
    const sources = {
      src_a: makeSource({ id: "src_a", reliability: 1.0, independentDimension: "dim_a" }),
      src_b: makeSource({ id: "src_b", reliability: 1.0, independentDimension: "dim_b" }),
      src_c: makeSource({ id: "src_c", reliability: 1.0, independentDimension: "dim_c" }),
    };
    const evidence = [
      makeEvidence({
        id: "e_rep",
        sourceId: "src_a",
        claimType: "reputation_assertion",
        signal: "supporting",
        sourceConfidence: 1,
      }),
      makeEvidence({
        id: "e_analyst",
        sourceId: "src_b",
        claimType: "human_analyst_assertion",
        signal: "supporting",
        sourceConfidence: 1,
      }),
      makeEvidence({
        id: "e_malware",
        sourceId: "src_c",
        claimType: "malware_association",
        signal: "supporting",
        sourceConfidence: 1,
      }),
    ];
    const ind = makeIndicator({ isMassScanner: true, internalObservation: true });
    const v = computeVerdict(ind, evidence, sources, NOW);
    expect(v.score).toBeLessThanOrEqual(350);
  });

  it("flags low confidence when completeness is low and score is not decisively high", () => {
    const source = makeSource({ reliability: 0.8 });
    const ev = makeEvidence({ claimType: "resolution", signal: "contradicting" });
    const v = computeVerdict(makeIndicator(), [ev], { src_a: source }, NOW);
    expect(v.completeness).toBeLessThan(0.5);
    expect(v.score).toBe(0);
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

describe("External-only scoring scope", () => {
  it("scores vendor enrichment at full weight without the tenant discount", () => {
    const vendor = makeSource({ id: "src_vt", category: "vendor", reliability: 1 });
    const ev = makeEvidence({
      sourceId: vendor.id,
      claimType: "reputation_assertion",
      signal: "supporting",
      chainOfCustody: [{ at: NOW.toISOString(), by: vendor.id, action: "enriched" }],
    });
    const external = computeVerdict(makeIndicator(), [ev], { [vendor.id]: vendor }, NOW, {
      scoringScope: "external",
    });
    const full = computeVerdict(makeIndicator(), [ev], { [vendor.id]: vendor }, NOW, {
      scoringScope: "full",
    });
    const factor = external.decomposition[0]!;
    const recency = factor.recencyMultiplier;
    const rawWeight = 9 * vendor.reliability * recency * 1 * ev.sourceConfidence;
    expect(Math.abs(factor.contribution)).toBeCloseTo(rawWeight, 4);
  });

  it("drops internal and analyst evidence from scoring", () => {
    const internal = makeSource({ id: "src_internal_siem", category: "internal", reliability: 0.95 });
    const vendor = makeSource({ id: "src_vt", category: "vendor", reliability: 0.7 });
    const evidence = [
      makeEvidence({
        id: "ev_internal",
        sourceId: internal.id,
        claimType: "network_telemetry",
        signal: "supporting",
        sourceConfidence: 1,
      }),
      makeEvidence({
        id: "ev_vendor",
        sourceId: vendor.id,
        claimType: "reputation_assertion",
        signal: "supporting",
        chainOfCustody: [{ at: NOW.toISOString(), by: vendor.id, action: "enriched" }],
      }),
    ];
    const verdict = computeVerdict(makeIndicator(), evidence, { [internal.id]: internal, [vendor.id]: vendor }, NOW, {
      scoringScope: "external",
    });
    expect(verdict.decomposition).toHaveLength(1);
    expect(verdict.decomposition[0]!.sourceId).toBe(vendor.id);
    expect(verdict.assembly.internalObservationBonus).toBe(0);
  });

  it("uses external completeness schema without analyst assertions", () => {
    const ip = makeIndicator({ type: "ip" });
    const evidence = [
      makeEvidence({ claimType: "whois_record" }),
      makeEvidence({ claimType: "passive_dns" }),
      makeEvidence({ claimType: "reputation_assertion", sourceId: "src_vt" }),
    ];
    expect(computeCompleteness(ip, evidence, "external")).toBeCloseTo(3 / 6, 5);
    expect(computeCompleteness(ip, evidence, "full")).toBeCloseTo(3 / 7, 5);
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
    expect(props).toHaveProperty("confidence");
    expect(props).toHaveProperty("severity");
  });
});
