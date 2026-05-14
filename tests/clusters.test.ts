// Computed groupings — §13.7. Infrastructure (threat-group bridge),
// behavioral cohort (same activity class, 30-day window), source cluster
// (shared collection pipeline). Bridge signal stated, no silent attribution.

import { describe, it, expect } from "vitest";
import { computeClusters } from "@/lib/clusters";
import { makeEvidence, makeIndicator, makeSource } from "./fixtures";

describe("computeClusters()", () => {
  it("forms an infrastructure cluster when 2+ indicators share a threat group", () => {
    const indicators = [
      makeIndicator({ id: "i1", threatGroupIds: ["tg_apt29"] }),
      makeIndicator({ id: "i2", threatGroupIds: ["tg_apt29"] }),
      makeIndicator({ id: "i3", threatGroupIds: ["tg_apt29"] }),
    ];
    const clusters = computeClusters(indicators, [], {});
    const infra = clusters.find((c) => c.kind === "infrastructure");
    expect(infra).toBeDefined();
    expect(infra!.indicatorIds).toHaveLength(3);
    expect(infra!.threatGroupId).toBe("tg_apt29");
  });

  it("does not form an infrastructure cluster with a single member", () => {
    const indicators = [makeIndicator({ id: "i1", threatGroupIds: ["tg_solo"] })];
    const clusters = computeClusters(indicators, [], {});
    expect(clusters.find((c) => c.kind === "infrastructure")).toBeUndefined();
  });

  it("forms a behavioral cohort with 3+ same-activity indicators in 30d", () => {
    const indicators = [
      makeIndicator({ id: "i1", activityClass: "c2", createdAt: "2026-05-10T00:00:00Z" }),
      makeIndicator({ id: "i2", activityClass: "c2", createdAt: "2026-05-12T00:00:00Z" }),
      makeIndicator({ id: "i3", activityClass: "c2", createdAt: "2026-05-15T00:00:00Z" }),
    ];
    const clusters = computeClusters(indicators, [], {});
    expect(clusters.some((c) => c.kind === "behavioral")).toBe(true);
  });

  it("forms a source cluster when 2+ indicators share high-reliability sources", () => {
    const sources = {
      src_a: makeSource({ id: "src_a", reliability: 0.9 }),
      src_b: makeSource({ id: "src_b", reliability: 0.85 }),
    };
    const evidence = [
      makeEvidence({ id: "e1", subjectId: "i1", sourceId: "src_a" }),
      makeEvidence({ id: "e2", subjectId: "i1", sourceId: "src_b" }),
      makeEvidence({ id: "e3", subjectId: "i2", sourceId: "src_a" }),
      makeEvidence({ id: "e4", subjectId: "i2", sourceId: "src_b" }),
    ];
    const indicators = [makeIndicator({ id: "i1" }), makeIndicator({ id: "i2" })];
    const clusters = computeClusters(indicators, evidence, sources);
    expect(clusters.some((c) => c.kind === "source")).toBe(true);
  });

  it("flags hasInternal when any cluster member is internally observed", () => {
    const indicators = [
      makeIndicator({ id: "i1", threatGroupIds: ["tg"], internalObservation: true }),
      makeIndicator({ id: "i2", threatGroupIds: ["tg"] }),
    ];
    const clusters = computeClusters(indicators, [], {});
    expect(clusters[0].hasInternal).toBe(true);
  });

  it("orders clusters by member count (largest first)", () => {
    const indicators = [
      makeIndicator({ id: "i1", threatGroupIds: ["small"] }),
      makeIndicator({ id: "i2", threatGroupIds: ["small"] }),
      makeIndicator({ id: "i3", threatGroupIds: ["big"] }),
      makeIndicator({ id: "i4", threatGroupIds: ["big"] }),
      makeIndicator({ id: "i5", threatGroupIds: ["big"] }),
    ];
    const clusters = computeClusters(indicators, [], {});
    // Largest infrastructure cluster (size 3) should appear before size 2
    const infra = clusters.filter((c) => c.kind === "infrastructure");
    expect(infra[0].indicatorIds.length).toBeGreaterThanOrEqual(
      infra[infra.length - 1].indicatorIds.length
    );
  });
});
