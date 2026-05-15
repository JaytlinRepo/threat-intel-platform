// Indicator-activity helper contracts. The Live dashboard's sightings lens
// depends on these answers being correct.

import { describe, it, expect } from "vitest";
import {
  computeIndicatorActivity,
  computeObservationTimeline,
  summarizeByType,
} from "@/lib/indicator-activity";
import { makeEvidence, makeIndicator } from "./fixtures";

const NOW = new Date("2026-05-15T12:00:00.000Z").getTime();
const day = 24 * 3600 * 1000;
const hours = (h: number) => new Date(NOW - h * 3600 * 1000).toISOString();
const daysAgo = (d: number) => new Date(NOW - d * day).toISOString();

describe("computeIndicatorActivity", () => {
  it("returns empty buckets for an empty inventory", () => {
    const result = computeIndicatorActivity([], [], NOW);
    expect(result.newToday).toEqual([]);
    expect(result.reEmerged).toEqual([]);
    expect(result.deprecatedSignal).toEqual([]);
  });

  it("classifies indicators created in the last 24h as new today", () => {
    const fresh = makeIndicator({ id: "i1", createdAt: hours(3) });
    const older = makeIndicator({ id: "i2", createdAt: daysAgo(5) });
    const result = computeIndicatorActivity([fresh, older], [], NOW);
    expect(result.newToday.map((i) => i.id)).toEqual(["i1"]);
  });

  it("flags re-emergence when there's a ≥30d gap then a fresh observation", () => {
    const ind = makeIndicator({ id: "i1", createdAt: daysAgo(120) });
    const evidence = [
      makeEvidence({ id: "e1", subjectId: "i1", observedAt: daysAgo(45) }),
      makeEvidence({ id: "e2", subjectId: "i1", observedAt: hours(2) }),
    ];
    const result = computeIndicatorActivity([ind], evidence, NOW);
    expect(result.reEmerged).toHaveLength(1);
    expect(result.reEmerged[0].indicator.id).toBe("i1");
    expect(result.reEmerged[0].dormancyDays).toBeGreaterThanOrEqual(30);
  });

  it("does not flag re-emergence when the gap is shorter than 30 days", () => {
    const ind = makeIndicator({ id: "i1", createdAt: daysAgo(60) });
    const evidence = [
      makeEvidence({ id: "e1", subjectId: "i1", observedAt: daysAgo(15) }),
      makeEvidence({ id: "e2", subjectId: "i1", observedAt: hours(2) }),
    ];
    const result = computeIndicatorActivity([ind], evidence, NOW);
    expect(result.reEmerged).toHaveLength(0);
  });

  it("does not flag re-emergence when the latest observation is older than 24h", () => {
    const ind = makeIndicator({ id: "i1", createdAt: daysAgo(120) });
    const evidence = [
      makeEvidence({ id: "e1", subjectId: "i1", observedAt: daysAgo(60) }),
      makeEvidence({ id: "e2", subjectId: "i1", observedAt: daysAgo(2) }),
    ];
    const result = computeIndicatorActivity([ind], evidence, NOW);
    expect(result.reEmerged).toHaveLength(0);
  });

  it("sorts re-emergences by dormancy descending (most surprising first)", () => {
    const a = makeIndicator({ id: "a", createdAt: daysAgo(120) });
    const b = makeIndicator({ id: "b", createdAt: daysAgo(120) });
    const evidence = [
      makeEvidence({ id: "ea1", subjectId: "a", observedAt: daysAgo(40) }),
      makeEvidence({ id: "ea2", subjectId: "a", observedAt: hours(1) }),
      makeEvidence({ id: "eb1", subjectId: "b", observedAt: daysAgo(90) }),
      makeEvidence({ id: "eb2", subjectId: "b", observedAt: hours(3) }),
    ];
    const result = computeIndicatorActivity([a, b], evidence, NOW);
    expect(result.reEmerged.map((r) => r.indicator.id)).toEqual(["b", "a"]);
  });

  it("flags deprecated indicators with a fresh observation in the last 7 days", () => {
    const ind = makeIndicator({
      id: "i1",
      state: "deprecated",
      createdAt: daysAgo(120),
    });
    const evidence = [makeEvidence({ id: "e1", subjectId: "i1", observedAt: daysAgo(3) })];
    const result = computeIndicatorActivity([ind], evidence, NOW);
    expect(result.deprecatedSignal).toHaveLength(0);
    // Single observation can't form re-emergence either; but with 2 we'd see deprecated-signal.
    const evidence2 = [
      makeEvidence({ id: "e0", subjectId: "i1", observedAt: daysAgo(40) }),
      makeEvidence({ id: "e1", subjectId: "i1", observedAt: daysAgo(3) }),
    ];
    const result2 = computeIndicatorActivity([ind], evidence2, NOW);
    expect(result2.deprecatedSignal).toHaveLength(1);
  });

  it("does not flag deprecated-signal when the indicator isn't deprecated", () => {
    const ind = makeIndicator({ id: "i1", state: "published", createdAt: daysAgo(120) });
    const evidence = [
      makeEvidence({ id: "e0", subjectId: "i1", observedAt: daysAgo(40) }),
      makeEvidence({ id: "e1", subjectId: "i1", observedAt: daysAgo(3) }),
    ];
    const result = computeIndicatorActivity([ind], evidence, NOW);
    expect(result.deprecatedSignal).toHaveLength(0);
  });
});

describe("computeObservationTimeline", () => {
  it("returns a 60-day buckets array with zeroes when there are no observations", () => {
    const series = computeObservationTimeline("i1", [], NOW);
    expect(series).toHaveLength(60);
    expect(series.every((n) => n === 0)).toBe(true);
  });

  it("buckets observations into the correct day", () => {
    const evidence = [
      makeEvidence({ id: "e1", subjectId: "i1", observedAt: hours(2) }),
      makeEvidence({ id: "e2", subjectId: "i1", observedAt: hours(5) }),
      makeEvidence({ id: "e3", subjectId: "i1", observedAt: daysAgo(30) }),
    ];
    const series = computeObservationTimeline("i1", evidence, NOW);
    expect(series[59]).toBe(2); // today
    expect(series[29]).toBe(1); // 30 days ago
  });

  it("ignores observations for other subjects", () => {
    const evidence = [
      makeEvidence({ id: "e1", subjectId: "i2", observedAt: hours(2) }),
    ];
    const series = computeObservationTimeline("i1", evidence, NOW);
    expect(series.every((n) => n === 0)).toBe(true);
  });
});

describe("summarizeByType", () => {
  it("counts by type", () => {
    const indicators = [
      makeIndicator({ id: "a", type: "ip" }),
      makeIndicator({ id: "b", type: "ip" }),
      makeIndicator({ id: "c", type: "domain" }),
    ];
    expect(summarizeByType(indicators)).toEqual({ ip: 2, domain: 1 });
  });
});
