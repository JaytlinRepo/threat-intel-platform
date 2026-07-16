import { describe, expect, it } from "vitest";
import {
  DEFAULT_RELIABILITY_AGGREGATION,
  DEFAULT_RELIABILITY_CALIBRATION,
  aggregateReliabilityProposals,
  computeReliabilityAdjustments,
  groundTruthFromOutcome,
} from "@/lib/reliability-calibration";
import type { DispositionOutcome } from "@/lib/types";
import { makeSource } from "./fixtures";
import type { Source, VerdictFactor } from "@/lib/types";

function factor(sourceId: string, contribution: number): VerdictFactor {
  return {
    evidenceId: `ev_${sourceId}_${contribution}`,
    claimType: "reputation_assertion",
    sourceId,
    contribution,
    weight: 9,
    recencyMultiplier: 1,
    explanation: "",
  };
}

function sources(entries: Array<[string, number]>): Record<string, Source> {
  return Object.fromEntries(
    entries.map(([id, reliability]) => [id, makeSource({ id, reliability })])
  );
}

function byId(adjustments: ReturnType<typeof computeReliabilityAdjustments>) {
  return new Map(adjustments.map((a) => [a.sourceId, a]));
}

describe("groundTruthFromOutcome", () => {
  it("maps disposition outcomes to malicious / benign / no-signal", () => {
    expect(groundTruthFromOutcome("false_positive")).toBe("benign");
    expect(groundTruthFromOutcome("blocked")).toBe("malicious");
    expect(groundTruthFromOutcome("bypassed")).toBe("malicious");
    expect(groundTruthFromOutcome("no_encounter")).toBeNull();
    expect(groundTruthFromOutcome("pending")).toBeNull();
  });
});

describe("computeReliabilityAdjustments", () => {
  it("false positive: penalizes the source that voted malicious, rewards the one that voted benign", () => {
    const adj = byId(
      computeReliabilityAdjustments({
        outcome: "false_positive",
        factors: [factor("src_bad", 10), factor("src_good", -8)],
        sources: sources([
          ["src_bad", 0.7],
          ["src_good", 0.6],
        ]),
      })
    );
    expect(adj.get("src_bad")!.correct).toBe(false);
    expect(adj.get("src_bad")!.to).toBeLessThan(0.7);
    expect(adj.get("src_good")!.correct).toBe(true);
    expect(adj.get("src_good")!.to).toBeGreaterThan(0.6);
  });

  it("blocked/bypassed: rewards the malicious voter, penalizes the benign voter", () => {
    for (const outcome of ["blocked", "bypassed"] as const) {
      const adj = byId(
        computeReliabilityAdjustments({
          outcome,
          factors: [factor("src_bad", 10), factor("src_good", -8)],
          sources: sources([
            ["src_bad", 0.7],
            ["src_good", 0.6],
          ]),
        })
      );
      expect(adj.get("src_bad")!.correct).toBe(true);
      expect(adj.get("src_bad")!.to).toBeGreaterThan(0.7);
      expect(adj.get("src_good")!.correct).toBe(false);
      expect(adj.get("src_good")!.to).toBeLessThan(0.6);
    }
  });

  it("no_encounter / pending carry no signal", () => {
    for (const outcome of ["no_encounter", "pending"] as const) {
      expect(
        computeReliabilityAdjustments({
          outcome,
          factors: [factor("src_bad", 10)],
          sources: sources([["src_bad", 0.7]]),
        })
      ).toEqual([]);
    }
  });

  it("penalty for a wrong vote outweighs the reward for a right one (no saturation)", () => {
    // Wrong vote (false positive, voted malicious) vs right vote of equal influence.
    const wrong = computeReliabilityAdjustments({
      outcome: "false_positive",
      factors: [factor("s", 10)],
      sources: sources([["s", 0.7]]),
    })[0]!;
    const right = computeReliabilityAdjustments({
      outcome: "blocked",
      factors: [factor("s", 10)],
      sources: sources([["s", 0.7]]),
    })[0]!;
    expect(Math.abs(wrong.delta)).toBeGreaterThan(Math.abs(right.delta));
  });

  it("scales the move by how much the source influenced the verdict", () => {
    const adj = byId(
      computeReliabilityAdjustments({
        outcome: "false_positive",
        factors: [factor("big", 20), factor("small", 4)],
        sources: sources([
          ["big", 0.7],
          ["small", 0.7],
        ]),
      })
    );
    expect(Math.abs(adj.get("big")!.delta)).toBeGreaterThan(Math.abs(adj.get("small")!.delta));
  });

  it("skips sources below the contribution floor and clamped sources", () => {
    const adj = byId(
      computeReliabilityAdjustments({
        outcome: "blocked",
        factors: [
          factor("tiny", 0.4), // below minAbsContribution (1) → skipped
          factor("maxed", 12), // correct but already at max → clamped → skipped
        ],
        sources: sources([
          ["tiny", 0.7],
          ["maxed", DEFAULT_RELIABILITY_CALIBRATION.max],
        ]),
      })
    );
    expect(adj.has("tiny")).toBe(false);
    expect(adj.has("maxed")).toBe(false);
  });

  it("does not mutate its inputs", () => {
    const src = sources([["s", 0.7]]);
    computeReliabilityAdjustments({
      outcome: "false_positive",
      factors: [factor("s", 10)],
      sources: src,
    });
    expect(src.s!.reliability).toBe(0.7);
  });
});

describe("aggregateReliabilityProposals", () => {
  function fpObservations(count: number, sourceId = "s") {
    return Array.from({ length: count }, () => ({
      outcome: "false_positive" as DispositionOutcome,
      factors: [factor(sourceId, 10)],
    }));
  }

  it("aggregates repeated dispositions into one proposal per source", () => {
    const proposals = aggregateReliabilityProposals({
      observations: fpObservations(4),
      sources: sources([["s", 0.7]]),
    });
    expect(proposals).toHaveLength(1);
    const [p] = proposals;
    expect(p!.dispositionCount).toBe(4);
    expect(p!.wrongVotes).toBe(4);
    expect(p!.netDelta).toBeLessThan(0);
    expect(p!.proposedReliability).toBeCloseTo(0.62, 5); // 0.7 - 4*0.02
  });

  it("requires minObservations before proposing a change", () => {
    expect(
      aggregateReliabilityProposals({
        observations: fpObservations(2), // < default minObservations (3)
        sources: sources([["s", 0.7]]),
      })
    ).toEqual([]);
  });

  it("caps total drift per window", () => {
    const proposals = aggregateReliabilityProposals({
      observations: fpObservations(10), // 10 * -0.02 = -0.20, beyond maxDrift
      sources: sources([["s", 0.7]]),
    });
    expect(Math.abs(proposals[0]!.netDelta)).toBeCloseTo(
      DEFAULT_RELIABILITY_AGGREGATION.maxDrift,
      5
    );
  });

  it("nets correct and wrong votes against each other", () => {
    const observations = [
      ...fpObservations(3), // 3 wrong (voted malicious, was benign)
      ...Array.from({ length: 3 }, () => ({
        outcome: "blocked" as DispositionOutcome,
        factors: [factor("s", 10)], // 3 correct (voted malicious, was malicious)
      })),
    ];
    const [p] = aggregateReliabilityProposals({
      observations,
      sources: sources([["s", 0.7]]),
    });
    expect(p!.correctVotes).toBe(3);
    expect(p!.wrongVotes).toBe(3);
    expect(p!.proposedReliability).toBeLessThan(0.7); // penalty outweighs reward
  });
});
