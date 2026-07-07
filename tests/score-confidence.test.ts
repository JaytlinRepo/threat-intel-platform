import { describe, expect, it } from "vitest";
import { computeScoreConfidence, computeVerdict } from "@/lib/scoring";
import { makeEvidence, makeIndicator, makeSource, NOW } from "./fixtures";

describe("computeScoreConfidence", () => {
  it("returns zero when there is no scoring evidence", () => {
    const verdict = computeVerdict(makeIndicator(), [], {}, NOW);
    expect(computeScoreConfidence(verdict)).toBe(0);
  });

  it("rewards tight uncertainty bands and solid coverage", () => {
    const source = makeSource({ reliability: 0.95, independentDimension: "dim_a" });
    const indicator = makeIndicator({ internalObservation: true, activityClass: "c2" });
    const evidence = [
      makeEvidence({
        claimType: "sandbox_detonation",
        signal: "supporting",
        sourceId: source.id,
      }),
      makeEvidence({
        id: "ev_b",
        claimType: "reputation_assertion",
        signal: "supporting",
        sourceId: source.id,
      }),
    ];
    const verdict = computeVerdict(indicator, evidence, { [source.id]: source }, NOW, {
      scoringScope: "full",
    });
    expect(computeScoreConfidence(verdict)).toBeGreaterThan(0.45);
  });

  it("does not collapse solely because sources disagree", () => {
    const supporting = makeSource({ id: "src_a", independentDimension: "dim_a" });
    const contradicting = makeSource({ id: "src_b", independentDimension: "dim_b" });
    const indicator = makeIndicator({ internalObservation: true });
    const evidence = [
      makeEvidence({
        id: "ev_support",
        claimType: "reputation_assertion",
        signal: "supporting",
        sourceId: supporting.id,
        sourceConfidence: 1,
      }),
      makeEvidence({
        id: "ev_contra",
        claimType: "reputation_assertion",
        signal: "contradicting",
        sourceId: contradicting.id,
        sourceConfidence: 1,
      }),
    ];
    const verdict = computeVerdict(
      indicator,
      evidence,
      { [supporting.id]: supporting, [contradicting.id]: contradicting },
      NOW,
      { scoringScope: "full" }
    );
    expect(verdict.aggregation.disagreement).toBeGreaterThan(0);
    expect(computeScoreConfidence(verdict)).toBeGreaterThan(0.2);
  });
});
