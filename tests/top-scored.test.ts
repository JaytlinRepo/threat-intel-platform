// Top-scored-in-window helper contracts. The Patterns + Trends 'Standouts'
// section depends on this ranking + windowing being correct.

import { describe, it, expect } from "vitest";
import { computeTopScoredInWindow } from "@/lib/week-overview";
import { makeEvidence, makeIndicator, makeSource } from "./fixtures";

const NOW = new Date("2026-05-15T12:00:00.000Z").getTime();
const day = 24 * 3600 * 1000;
const daysAgo = (d: number) => new Date(NOW - d * day).toISOString();

const sources = {
  src_a: makeSource({ id: "src_a", reliability: 0.9 }),
  src_b: makeSource({ id: "src_b", reliability: 0.5 }),
};

describe("computeTopScoredInWindow", () => {
  it("returns an empty list when no indicators arrived in the window", () => {
    const indicators = [makeIndicator({ id: "a", createdAt: daysAgo(15) })];
    expect(computeTopScoredInWindow(indicators, [], sources, 7, 5, NOW)).toEqual([]);
  });

  it("only considers indicators created in the last windowDays", () => {
    const indicators = [
      makeIndicator({ id: "in", createdAt: daysAgo(3) }),
      makeIndicator({ id: "out", createdAt: daysAgo(10) }),
    ];
    const result = computeTopScoredInWindow(indicators, [], sources, 7, 5, NOW);
    expect(result.map((r) => r.indicator.id)).toEqual(["in"]);
  });

  it("sorts by verdict score descending", () => {
    // Two indicators, same age window; one with stronger evidence.
    const big = makeIndicator({
      id: "big",
      createdAt: daysAgo(1),
      internalObservation: true,
      internalObservationCount: 50,
      threatGroupIds: ["tg_apt29"],
    });
    const small = makeIndicator({ id: "small", createdAt: daysAgo(1) });
    const evidence = [
      makeEvidence({ id: "e1", subjectId: "big", sourceId: "src_a", sourceConfidence: 0.95 }),
      makeEvidence({ id: "e2", subjectId: "big", sourceId: "src_b", sourceConfidence: 0.7 }),
      makeEvidence({ id: "e3", subjectId: "small", sourceId: "src_b", sourceConfidence: 0.3 }),
    ];
    const result = computeTopScoredInWindow(
      [big, small],
      evidence,
      sources,
      7,
      5,
      NOW
    );
    expect(result.map((r) => r.indicator.id)).toEqual(["big", "small"]);
    expect(result[0].verdict.score).toBeGreaterThanOrEqual(result[1].verdict.score);
  });

  it("respects the topN cap", () => {
    const indicators = Array.from({ length: 10 }, (_, i) =>
      makeIndicator({ id: `i${i}`, createdAt: daysAgo(1) })
    );
    const result = computeTopScoredInWindow(indicators, [], sources, 7, 3, NOW);
    expect(result.length).toBe(3);
  });

  it("scales window for trends (30 / 90 days)", () => {
    const indicators = [
      makeIndicator({ id: "recent", createdAt: daysAgo(5) }),
      makeIndicator({ id: "older", createdAt: daysAgo(60) }),
      makeIndicator({ id: "ancient", createdAt: daysAgo(180) }),
    ];
    const win30 = computeTopScoredInWindow(indicators, [], sources, 30, 5, NOW);
    const win90 = computeTopScoredInWindow(indicators, [], sources, 90, 5, NOW);
    expect(win30.map((r) => r.indicator.id)).toEqual(["recent"]);
    expect(win90.map((r) => r.indicator.id).sort()).toEqual(["older", "recent"]);
  });

  it("ignores evidence for indicators outside the window", () => {
    const inWindow = makeIndicator({ id: "in", createdAt: daysAgo(2) });
    const outOfWindow = makeIndicator({ id: "out", createdAt: daysAgo(60) });
    const evidence = [
      makeEvidence({ id: "e1", subjectId: "out", sourceId: "src_a" }),
    ];
    const result = computeTopScoredInWindow(
      [inWindow, outOfWindow],
      evidence,
      sources,
      7,
      5,
      NOW
    );
    expect(result.map((r) => r.indicator.id)).toEqual(["in"]);
  });
});
