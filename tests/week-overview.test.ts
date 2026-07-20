// Weekly indicator overview contracts. The Patterns dashboard depends on
// these aggregates being correct — top strip counts + the three ranked
// patterns lists.

import { describe, it, expect } from "vitest";
import { computeWindowOverview } from "@/lib/week-overview";
import { makeIndicator, makeThreatGroup } from "./fixtures";

const NOW = new Date("2026-05-15T12:00:00.000Z").getTime();
const day = 24 * 3600 * 1000;
const daysAgo = (d: number) => new Date(NOW - d * day).toISOString();

const apt29 = makeThreatGroup({ id: "tg_apt29", canonicalName: "APT29" });
const fin7 = makeThreatGroup({ id: "tg_fin7", canonicalName: "FIN7" });

describe("computeWindowOverview — counts", () => {
  it("returns zero counts for an empty inventory", () => {
    const r = computeWindowOverview([], [], 7, NOW);
    expect(r.newCount.value).toBe(0);
    expect(r.internallyObserved.value).toBe(0);
    expect(r.attributed.value).toBe(0);
    expect(r.techniqueTagged.value).toBe(0);
    expect(r.topGroups).toEqual([]);
    expect(r.topTechniques).toEqual([]);
    expect(r.topActivities).toEqual([]);
  });

  it("counts only indicators in the last 7 days", () => {
    const indicators = [
      makeIndicator({ id: "a", createdAt: daysAgo(2) }),
      makeIndicator({ id: "b", createdAt: daysAgo(6) }),
      makeIndicator({ id: "c", createdAt: daysAgo(10) }), // outside window
    ];
    const r = computeWindowOverview(indicators, [], 7, NOW);
    expect(r.newCount.value).toBe(2);
  });

  it("computes deltaVsPrior as this-week minus prior-week", () => {
    const indicators = [
      // 3 this week
      makeIndicator({ id: "a", createdAt: daysAgo(1) }),
      makeIndicator({ id: "b", createdAt: daysAgo(3) }),
      makeIndicator({ id: "c", createdAt: daysAgo(6) }),
      // 1 prior week
      makeIndicator({ id: "d", createdAt: daysAgo(9) }),
    ];
    const r = computeWindowOverview(indicators, [], 7, NOW);
    expect(r.newCount.deltaVsPrior).toBe(2);
  });

  it("counts internally-observed only within this week", () => {
    const indicators = [
      makeIndicator({ id: "a", createdAt: daysAgo(1), internalObservation: true }),
      makeIndicator({ id: "b", createdAt: daysAgo(2), internalObservation: false }),
      makeIndicator({ id: "c", createdAt: daysAgo(10), internalObservation: true }), // outside
    ];
    const r = computeWindowOverview(indicators, [], 7, NOW);
    expect(r.internallyObserved.value).toBe(1);
  });

  it("counts attributed only when threatGroupIds is non-empty", () => {
    const indicators = [
      makeIndicator({ id: "a", createdAt: daysAgo(1), threatGroupIds: ["tg_apt29"] }),
      makeIndicator({ id: "b", createdAt: daysAgo(2), threatGroupIds: [] }),
    ];
    const r = computeWindowOverview(indicators, [apt29], 7, NOW);
    expect(r.attributed.value).toBe(1);
  });

  it("counts technique-tagged only when mitreTechniques has entries", () => {
    const indicators = [
      makeIndicator({ id: "a", createdAt: daysAgo(1), mitreTechniques: ["T1566.001"] }),
      makeIndicator({ id: "b", createdAt: daysAgo(2), mitreTechniques: [] }),
      makeIndicator({ id: "c", createdAt: daysAgo(2), mitreTechniques: undefined }),
    ];
    const r = computeWindowOverview(indicators, [], 7, NOW);
    expect(r.techniqueTagged.value).toBe(1);
  });
});

describe("computeWindowOverview — sparklines", () => {
  it("each sparkline is 7 days long, oldest → newest", () => {
    const indicators = [
      makeIndicator({ id: "a", createdAt: daysAgo(0) }),
      makeIndicator({ id: "b", createdAt: daysAgo(6) }),
    ];
    const r = computeWindowOverview(indicators, [], 7, NOW);
    expect(r.newCount.series).toHaveLength(7);
    expect(r.newCount.series[6]).toBe(1); // today
    expect(r.newCount.series[0]).toBe(1); // 6 days ago
  });
});

describe("computeWindowOverview — patterns ranking", () => {
  it("ranks threat groups by new-indicator count descending", () => {
    const indicators = [
      makeIndicator({ id: "a", createdAt: daysAgo(1), threatGroupIds: ["tg_apt29"] }),
      makeIndicator({ id: "b", createdAt: daysAgo(2), threatGroupIds: ["tg_apt29"] }),
      makeIndicator({ id: "c", createdAt: daysAgo(3), threatGroupIds: ["tg_fin7"] }),
    ];
    const r = computeWindowOverview(indicators, [apt29, fin7], 7, NOW);
    expect(r.topGroups[0]).toMatchObject({ id: "tg_apt29", label: "APT29", count: 2 });
    expect(r.topGroups[1]).toMatchObject({ id: "tg_fin7", label: "FIN7", count: 1 });
  });

  it("ranks techniques by occurrence count across this week's indicators", () => {
    const indicators = [
      makeIndicator({
        id: "a",
        createdAt: daysAgo(1),
        mitreTechniques: ["T1566.001", "T1071.001"],
      }),
      makeIndicator({ id: "b", createdAt: daysAgo(2), mitreTechniques: ["T1566.001"] }),
    ];
    const r = computeWindowOverview(indicators, [], 7, NOW);
    expect(r.topTechniques[0]).toMatchObject({ count: 2 });
    expect(r.topTechniques[0].id).toBe("T1566.001");
  });

  it("ranks activity classes by new-indicator count", () => {
    const indicators = [
      makeIndicator({ id: "a", createdAt: daysAgo(1), activityClass: "c2" }),
      makeIndicator({ id: "b", createdAt: daysAgo(2), activityClass: "c2" }),
      makeIndicator({ id: "c", createdAt: daysAgo(3), activityClass: "scanning" }),
    ];
    const r = computeWindowOverview(indicators, [], 7, NOW);
    expect(r.topActivities[0]).toMatchObject({ id: "c2", count: 2 });
    expect(r.topActivities[1]).toMatchObject({ id: "scanning", count: 1 });
  });

  it("excludes indicators outside the 7-day window from patterns", () => {
    const indicators = [
      makeIndicator({ id: "a", createdAt: daysAgo(10), threatGroupIds: ["tg_apt29"] }),
    ];
    const r = computeWindowOverview(indicators, [apt29], 7, NOW);
    expect(r.topGroups).toEqual([]);
  });
});
