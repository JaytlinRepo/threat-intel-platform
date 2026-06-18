import { describe, expect, it } from "vitest";
import { computeClusters } from "@/lib/clusters";
import { filterClusters } from "@/lib/workbench-entity-search";
import {
  describeWorkbenchListQuery,
  parseWorkbenchListQuery,
} from "@/lib/workbench-list-query";
import { seedEvidence, seedIndicators, seedThreatGroups } from "@/lib/seed";

describe("parseWorkbenchListQuery", () => {
  it("strips tab filler and binds last 24 hours", () => {
    const parsed = parseWorkbenchListQuery("groups in last 24 hours");
    expect(parsed.text).toBe("");
    expect(parsed.activeWithinDays).toBe(1);
    expect(describeWorkbenchListQuery(parsed)).toEqual(["Seen in the last 24 hours"]);
  });

  it("keeps meaningful text terms", () => {
    const parsed = parseWorkbenchListQuery("internal TLS clusters last week", "/workbench/groups");
    expect(parsed.text).toBe("tls");
    expect(parsed.activeWithinDays).toBe(7);
    expect(parsed.internalOnly).toBe(true);
  });

  it("binds custom day windows and strips active filler", () => {
    const parsed = parseWorkbenchListQuery("active last 3 days");
    expect(parsed.text).toBe("");
    expect(parsed.activeWithinDays).toBe(3);
    expect(describeWorkbenchListQuery(parsed)).toEqual(["Active in the last 3 days"]);
  });

  it("binds N days ago phrasing", () => {
    const parsed = parseWorkbenchListQuery("active 6 days ago");
    expect(parsed.text).toBe("");
    expect(parsed.activeWithinDays).toBe(6);
    expect(describeWorkbenchListQuery(parsed)).toEqual(["Active in the last 6 days"]);
  });
});

describe("filterClusters", () => {
  const indicators = seedIndicators;
  const evidence = seedEvidence;
  const sources = Object.fromEntries(
    [...new Set(evidence.map((e) => e.sourceId))].map((id) => [
      id,
      { id, name: id, category: "feed" as const, reliability: 0.8 },
    ])
  );
  const clusters = computeClusters(indicators, evidence, sources, seedThreatGroups);

  it("returns clusters active in the last 24 hours", () => {
    const filtered = filterClusters(clusters, indicators, seedThreatGroups, "groups in last 24 hours");
    expect(filtered.length).toBeGreaterThan(0);
    expect(filtered.length).toBeLessThan(clusters.length);
    for (const cluster of filtered) {
      const cutoff = Date.now() - 24 * 3600 * 1000;
      expect(new Date(cluster.lastSeen).getTime()).toBeGreaterThanOrEqual(cutoff);
    }
  });
});
