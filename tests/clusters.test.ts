// Evidence-backed association clusters — infrastructure fingerprints, artifact
// bridges, attribution overlap, behavioral cohorts, source pipelines.

import { describe, it, expect } from "vitest";
import { computeClusters, clusterGroupId, formatClusterGroupId } from "@/lib/clusters";
import { makeEvidence, makeIndicator, makeSource } from "./fixtures";

describe("computeClusters()", () => {
  it("forms an attribution cluster when 2+ indicators share a threat group", () => {
    const indicators = [
      makeIndicator({ id: "i1", threatGroupIds: ["tg_apt29"] }),
      makeIndicator({ id: "i2", threatGroupIds: ["tg_apt29"] }),
      makeIndicator({ id: "i3", threatGroupIds: ["tg_apt29"] }),
    ];
    const clusters = computeClusters(indicators, [], {});
    const attr = clusters.find((c) => c.kind === "attribution");
    expect(attr).toBeDefined();
    expect(attr!.indicatorIds).toHaveLength(3);
    expect(attr!.threatGroupId).toBe("tg_apt29");
    expect(attr!.bridgeType).toBe("attribution_overlap");
    expect(attr!.groupId).toBeGreaterThanOrEqual(400_000);
    expect(attr!.groupId).toBeLessThan(1_000_000);
  });

  it("forms an infrastructure fingerprint cluster from shared TLS evidence", () => {
    const indicators = [makeIndicator({ id: "i1" }), makeIndicator({ id: "i2" })];
    const evidence = [
      makeEvidence({
        id: "e1",
        subjectId: "i1",
        claimType: "tls_observation",
        claimValue: "TLS cert CN matches NOBELIUM template, valid 90d.",
      }),
      makeEvidence({
        id: "e2",
        subjectId: "i2",
        claimType: "tls_observation",
        claimValue: "TLS cert CN matches NOBELIUM template, valid 30d.",
      }),
    ];
    const infra = computeClusters(indicators, evidence, {}).find((c) => c.kind === "infrastructure");
    expect(infra).toBeDefined();
    expect(infra!.bridgeType).toBe("infra_fingerprint");
    expect(infra!.supportingEvidenceIds).toEqual(expect.arrayContaining(["e1", "e2"]));
  });

  it("forms an artifact cluster from transitive infrastructure_overlap", () => {
    const indicators = [makeIndicator({ id: "i1" }), makeIndicator({ id: "i2" })];
    const evidence = [
      makeEvidence({
        id: "e1",
        subjectId: "i2",
        claimType: "infrastructure_overlap",
        isTransitive: true,
        bridgingEntityId: "i1",
        claimValue: "Bridges via shared C2.",
      }),
    ];
    const artifact = computeClusters(indicators, evidence, {}).find((c) => c.kind === "artifact");
    expect(artifact).toBeDefined();
    expect(artifact!.indicatorIds.sort()).toEqual(["i1", "i2"]);
  });

  it("does not form an attribution cluster with a single member", () => {
    const indicators = [makeIndicator({ id: "i1", threatGroupIds: ["tg_solo"] })];
    const clusters = computeClusters(indicators, [], {});
    expect(clusters.find((c) => c.kind === "attribution")).toBeUndefined();
  });

  it("forms a behavioral cohort with 3+ same-activity indicators sharing a pattern in 30d", () => {
    const indicators = [
      makeIndicator({
        id: "i1",
        activityClass: "c2",
        threatGroupIds: ["tg_apt29"],
        createdAt: "2026-05-10T00:00:00Z",
      }),
      makeIndicator({
        id: "i2",
        activityClass: "c2",
        threatGroupIds: ["tg_apt29"],
        createdAt: "2026-05-12T00:00:00Z",
      }),
      makeIndicator({
        id: "i3",
        activityClass: "c2",
        threatGroupIds: ["tg_apt29"],
        createdAt: "2026-05-15T00:00:00Z",
      }),
    ];
    const clusters = computeClusters(indicators, [], {});
    expect(clusters.some((c) => c.kind === "behavioral")).toBe(true);
  });

  it("does not form a behavioral cohort from activity alone without a shared pattern", () => {
    const indicators = [
      makeIndicator({ id: "i1", activityClass: "c2", createdAt: "2026-05-10T00:00:00Z" }),
      makeIndicator({ id: "i2", activityClass: "c2", createdAt: "2026-05-12T00:00:00Z" }),
      makeIndicator({ id: "i3", activityClass: "c2", createdAt: "2026-05-15T00:00:00Z" }),
    ];
    const clusters = computeClusters(indicators, [], {});
    expect(clusters.some((c) => c.kind === "behavioral")).toBe(false);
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

  it("ranks infrastructure fingerprints before attribution overlap", () => {
    const indicators = [
      makeIndicator({ id: "i1", threatGroupIds: ["tg"] }),
      makeIndicator({ id: "i2", threatGroupIds: ["tg"] }),
    ];
    const evidence = [
      makeEvidence({
        id: "e1",
        subjectId: "i1",
        claimType: "tls_observation",
        claimValue: "TLS cert CN matches SHARED template.",
      }),
      makeEvidence({
        id: "e2",
        subjectId: "i2",
        claimType: "tls_observation",
        claimValue: "TLS cert CN matches SHARED template.",
      }),
    ];
    const clusters = computeClusters(indicators, evidence, {});
    expect(clusters[0].kind).toBe("infrastructure");
    expect(clusters.some((c) => c.kind === "attribution")).toBe(true);
  });

  it("assigns a stable numeric groupId per cluster", () => {
    const id = "cluster_attr_tg_apt29";
    expect(clusterGroupId(id)).toBe(clusterGroupId(id));
    expect(formatClusterGroupId(clusterGroupId(id))).toMatch(/^\d+$/);
  });

  it("excludes retired indicators (deprecated / deleted) from clustering", () => {
    const indicators = [
      makeIndicator({ id: "i1", threatGroupIds: ["tg_apt29"], state: "deprecated" }),
      makeIndicator({
        id: "i2",
        threatGroupIds: ["tg_apt29"],
        deletedAt: "2026-05-02T00:00:00.000Z",
      }),
      makeIndicator({ id: "i3", threatGroupIds: ["tg_apt29"] }),
    ];
    // Only one live member for tg_apt29 → below the min-2 threshold → no cluster.
    const clusters = computeClusters(indicators, [], {});
    expect(clusters.some((c) => c.kind === "attribution")).toBe(false);
  });

  it("activeWithinDays drops clusters whose most recent member is stale", () => {
    const now = new Date("2026-05-01T00:00:00.000Z").getTime();
    const stale = "2025-10-01T00:00:00.000Z"; // ~212 days before `now`
    const indicators = [
      makeIndicator({ id: "i1", threatGroupIds: ["tg_apt29"], createdAt: stale }),
      makeIndicator({ id: "i2", threatGroupIds: ["tg_apt29"], createdAt: stale }),
    ];
    // All-time still surfaces it; the 90-day active window drops it.
    expect(
      computeClusters(indicators, [], {}, [], [], { now }).some((c) => c.kind === "attribution")
    ).toBe(true);
    expect(
      computeClusters(indicators, [], {}, [], [], { activeWithinDays: 90, now }).some(
        (c) => c.kind === "attribution"
      )
    ).toBe(false);
  });
});
