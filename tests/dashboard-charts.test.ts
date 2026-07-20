import { describe, it, expect } from "vitest";
import {
  computeDailyActivityStacks,
  metricSnapshotsFromOverview,
} from "@/lib/dashboard-charts";
import { computeWindowOverview } from "@/lib/week-overview";
import { makeIndicator } from "./fixtures";

const NOW = new Date("2026-05-15T12:00:00.000Z").getTime();
const day = 24 * 3600 * 1000;
const daysAgo = (d: number) => new Date(NOW - d * day).toISOString();

describe("computeDailyActivityStacks()", () => {
  it("buckets arrivals by activity class per day", () => {
    const indicators = [
      makeIndicator({ id: "a", activityClass: "c2", createdAt: daysAgo(1) }),
      makeIndicator({ id: "b", activityClass: "c2", createdAt: daysAgo(1) }),
      makeIndicator({ id: "c", activityClass: "scanning", createdAt: daysAgo(2) }),
    ];
    const stacks = computeDailyActivityStacks(indicators, 7, NOW);
    const c2 = stacks.segments.find((s) => s.id === "c2");
    expect(c2).toBeDefined();
    expect(c2!.values[5]).toBe(2);
    expect(c2!.values[4]).toBe(0);
  });
});

describe("metricSnapshotsFromOverview()", () => {
  it("derives prior counts from deltaVsPrior", () => {
    const overview = computeWindowOverview(
      [
        makeIndicator({ id: "a", createdAt: daysAgo(1) }),
        makeIndicator({ id: "b", createdAt: daysAgo(2) }),
        makeIndicator({ id: "c", createdAt: daysAgo(9) }),
      ],
      [],
      7,
      NOW
    );
    const snaps = metricSnapshotsFromOverview(overview);
    const newRow = snaps.find((s) => s.label === "New indicators");
    expect(newRow).toBeDefined();
    expect(newRow!.current).toBe(2);
    expect(newRow!.prior).toBe(1);
    expect(newRow!.delta).toBe(1);
  });
});

describe("computeWindowOverview — topTactics", () => {
  it("rolls technique tags up to tactic counts", () => {
    const overview = computeWindowOverview(
      [
        makeIndicator({
          id: "a",
          createdAt: daysAgo(1),
          mitreTechniques: ["T1071.001", "T1566.001"],
        }),
        makeIndicator({
          id: "b",
          createdAt: daysAgo(2),
          mitreTechniques: ["T1071.001"],
        }),
      ],
      [],
      7,
      NOW
    );
    expect(overview.topTactics.length).toBeGreaterThan(0);
    const command = overview.topTactics.find((t) => t.id === "command-and-control");
    expect(command?.count).toBe(2);
  });
});
