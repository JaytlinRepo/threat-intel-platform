// IR coverage helper contracts.

import { describe, it, expect } from "vitest";
import { computeIRCoverage, coverageStatusRank } from "@/lib/ir-coverage";
import type { IntelligenceRequirement } from "@/lib/types";
import { makeEvidence, makeIndicator, makeSource, makeThreatGroup } from "./fixtures";

const NOW = new Date("2026-05-15T00:00:00.000Z").getTime();
const day = 24 * 3600 * 1000;
const iso = (offsetDays: number) => new Date(NOW - offsetDays * day).toISOString();

// IR that matches the existing computeIRMatches heuristic when an indicator
// is attributed to tg_apt29.
const aptIR: IntelligenceRequirement = {
  id: "ir_apt_targeting_us",
  pir: "PIR-1: APT targeting our sector",
  description: "",
  priority: "p0",
  owner: "u_test",
  active: true,
};

const apt29 = makeThreatGroup({ id: "tg_apt29", canonicalName: "APT29" });

describe("computeIRCoverage", () => {
  it("returns dark for an active IR with zero matches", () => {
    const coverage = computeIRCoverage(aptIR, [], [], [apt29], {}, NOW);
    expect(coverage.status).toBe("dark");
    expect(coverage.totalMatches).toBe(0);
    expect(coverage.newThisWeek).toBe(0);
    expect(coverage.mostRecent).toBeNull();
    expect(coverage.topContributor).toBeNull();
    expect(coverage.dailySeries).toHaveLength(30);
    expect(coverage.dailySeries.every((n) => n === 0)).toBe(true);
  });

  it("returns dark for an inactive IR (matching is skipped upstream)", () => {
    const inactiveIR = { ...aptIR, active: false };
    const ind = makeIndicator({ id: "ind_1", threatGroupIds: ["tg_apt29"], createdAt: iso(0) });
    const coverage = computeIRCoverage(inactiveIR, [ind], [], [apt29], {}, NOW);
    // computeIRMatches filters to active IRs, so inactive IRs report 0 matches
    // regardless of inventory. Status is dark because the IR is inactive.
    expect(coverage.status).toBe("dark");
    expect(coverage.totalMatches).toBe(0);
  });

  it("returns healthy when an active IR has a match in the last 7 days", () => {
    const ind = makeIndicator({ id: "ind_1", threatGroupIds: ["tg_apt29"], createdAt: iso(2) });
    const coverage = computeIRCoverage(aptIR, [ind], [], [apt29], {}, NOW);
    expect(coverage.status).toBe("healthy");
    expect(coverage.newThisWeek).toBe(1);
  });

  it("returns low when matches exist but none in the last 7 days", () => {
    const ind = makeIndicator({ id: "ind_1", threatGroupIds: ["tg_apt29"], createdAt: iso(10) });
    const coverage = computeIRCoverage(aptIR, [ind], [], [apt29], {}, NOW);
    expect(coverage.status).toBe("low");
    expect(coverage.newThisWeek).toBe(0);
    expect(coverage.totalMatches).toBe(1);
  });

  it("returns dark when matches exist but none in the last 30 days", () => {
    const ind = makeIndicator({ id: "ind_1", threatGroupIds: ["tg_apt29"], createdAt: iso(45) });
    const coverage = computeIRCoverage(aptIR, [ind], [], [apt29], {}, NOW);
    expect(coverage.status).toBe("dark");
    expect(coverage.totalMatches).toBe(1);
  });

  it("buckets the daily series by day-since-now (oldest → newest)", () => {
    const indicators = [
      makeIndicator({ id: "i1", threatGroupIds: ["tg_apt29"], createdAt: iso(0) }),
      makeIndicator({ id: "i2", threatGroupIds: ["tg_apt29"], createdAt: iso(0) }),
      makeIndicator({ id: "i3", threatGroupIds: ["tg_apt29"], createdAt: iso(29) }),
    ];
    const coverage = computeIRCoverage(aptIR, indicators, [], [apt29], {}, NOW);
    expect(coverage.dailySeries[29]).toBe(2); // today
    expect(coverage.dailySeries[0]).toBe(1); // 29 days ago
    expect(coverage.totalMatches).toBe(3);
  });

  it("identifies the top contributor by evidence count and share", () => {
    const ind = makeIndicator({ id: "i1", threatGroupIds: ["tg_apt29"], createdAt: iso(2) });
    const sources = {
      src_a: makeSource({ id: "src_a", name: "Source A" }),
      src_b: makeSource({ id: "src_b", name: "Source B" }),
    };
    const evidence = [
      makeEvidence({ id: "e1", subjectId: "i1", sourceId: "src_a" }),
      makeEvidence({ id: "e2", subjectId: "i1", sourceId: "src_a" }),
      makeEvidence({ id: "e3", subjectId: "i1", sourceId: "src_b" }),
    ];
    const coverage = computeIRCoverage(aptIR, [ind], evidence, [apt29], sources, NOW);
    expect(coverage.topContributor).not.toBeNull();
    expect(coverage.topContributor?.sourceId).toBe("src_a");
    expect(coverage.topContributor?.sourceName).toBe("Source A");
    expect(coverage.topContributor?.evidenceCount).toBe(2);
    expect(coverage.topContributor?.share).toBeCloseTo(2 / 3, 5);
  });

  it("records the most-recent match timestamp", () => {
    const indicators = [
      makeIndicator({ id: "i1", threatGroupIds: ["tg_apt29"], createdAt: iso(10) }),
      makeIndicator({ id: "i2", threatGroupIds: ["tg_apt29"], createdAt: iso(2) }),
      makeIndicator({ id: "i3", threatGroupIds: ["tg_apt29"], createdAt: iso(5) }),
    ];
    const coverage = computeIRCoverage(aptIR, indicators, [], [apt29], {}, NOW);
    expect(coverage.mostRecent).toBe(iso(2));
  });
});

describe("coverageStatusRank", () => {
  it("orders dark before low before healthy", () => {
    expect(coverageStatusRank("dark")).toBeLessThan(coverageStatusRank("low"));
    expect(coverageStatusRank("low")).toBeLessThan(coverageStatusRank("healthy"));
  });
});
