import { describe, it, expect } from "vitest";
import {
  evaluateClusterDefinition,
  previewClusterDefinition,
  signaturesForIndicator,
  validateClusterDefinition,
} from "@/lib/custom-clusters";
import { makeIndicator } from "./fixtures";
import type { ClusterDefinition } from "@/lib/types";

describe("validateClusterDefinition()", () => {
  it("rejects empty name", () => {
    expect(
      validateClusterDefinition({ name: "  ", dimensions: ["shared_threat_group"] })
    ).toMatch(/name/i);
  });

  it("rejects time-only dimensions", () => {
    expect(
      validateClusterDefinition({ name: "x", dimensions: ["within_7_days"] })
    ).toMatch(/grouping/i);
  });

  it("accepts valid rule", () => {
    expect(
      validateClusterDefinition({
        name: "APT overlap",
        dimensions: ["shared_threat_group", "within_30_days"],
      })
    ).toBeNull();
  });

  it("rejects activity-only rules without a pattern dimension", () => {
    expect(
      validateClusterDefinition({
        name: "All C2",
        dimensions: ["shared_activity_class"],
      })
    ).toMatch(/pattern/i);
  });

  it("accepts activity paired with environment context", () => {
    expect(
      validateClusterDefinition({
        name: "Internal C2",
        dimensions: ["shared_activity_class", "internal_observation"],
      })
    ).toBeNull();
  });
});

describe("evaluateClusterDefinition()", () => {
  const def: ClusterDefinition = {
    id: "cd_test",
    name: "APT29 phishing",
    dimensions: ["shared_threat_group", "shared_activity_class"],
    minMembers: 2,
    createdBy: "u_test",
    createdAt: new Date().toISOString(),
  };

  it("groups indicators sharing threat group and activity class", () => {
    const indicators = [
      makeIndicator({
        id: "i1",
        threatGroupIds: ["tg_apt29"],
        activityClass: "phishing_infrastructure",
      }),
      makeIndicator({
        id: "i2",
        threatGroupIds: ["tg_apt29"],
        activityClass: "phishing_infrastructure",
      }),
      makeIndicator({
        id: "i3",
        threatGroupIds: ["tg_apt29"],
        activityClass: "c2",
      }),
    ];
    const clusters = evaluateClusterDefinition(def, indicators, [], {});
    expect(clusters).toHaveLength(1);
    expect(clusters[0]!.kind).toBe("custom");
    expect(clusters[0]!.indicatorIds.sort()).toEqual(["i1", "i2"]);
    expect(clusters[0]!.customRuleId).toBe("cd_test");
    expect(clusters[0]!.bridgeType).toBe("user_defined");
  });

  it("respects minMembers", () => {
    const indicators = [
      makeIndicator({ id: "i1", threatGroupIds: ["tg_apt29"], activityClass: "c2" }),
    ];
    const clusters = evaluateClusterDefinition(def, indicators, [], {});
    expect(clusters).toHaveLength(0);
  });

  it("filters by time window when within_30_days is set", () => {
    const now = Date.now();
    const indicators = [
      makeIndicator({
        id: "i1",
        threatGroupIds: ["tg_apt29"],
        activityClass: "phishing_infrastructure",
        createdAt: new Date(now - 5 * 86400000).toISOString(),
      }),
      makeIndicator({
        id: "i2",
        threatGroupIds: ["tg_apt29"],
        activityClass: "phishing_infrastructure",
        createdAt: new Date(now - 10 * 86400000).toISOString(),
      }),
    ];
    const timeDef: ClusterDefinition = {
      ...def,
      dimensions: ["shared_threat_group", "shared_activity_class", "within_30_days"],
    };
    const clusters = evaluateClusterDefinition(timeDef, indicators, [], {});
    expect(clusters).toHaveLength(1);
    expect(clusters[0]!.indicatorIds.sort()).toEqual(["i1", "i2"]);

    const stale = makeIndicator({
      id: "i3",
      threatGroupIds: ["tg_apt29"],
      activityClass: "phishing_infrastructure",
      createdAt: new Date(now - 45 * 86400000).toISOString(),
    });
    const none = evaluateClusterDefinition(timeDef, [...indicators, stale], [], {});
    expect(none).toHaveLength(0);
  });
});

describe("signaturesForIndicator()", () => {
  it("returns empty when a dimension has no value", () => {
    const indicator = makeIndicator({ id: "i1", threatGroupIds: [] });
    const sigs = signaturesForIndicator(indicator, [], {}, ["shared_threat_group"]);
    expect(sigs).toEqual([]);
  });
});

describe("previewClusterDefinition()", () => {
  it("returns counts for current tenant slice", () => {
    const indicators = [
      makeIndicator({ id: "i1", threatGroupIds: ["tg_apt29"], activityClass: "c2" }),
      makeIndicator({ id: "i2", threatGroupIds: ["tg_apt29"], activityClass: "c2" }),
    ];
    const preview = previewClusterDefinition(
      { dimensions: ["shared_threat_group", "shared_activity_class"], minMembers: 2 },
      indicators,
      [],
      {}
    );
    expect(preview.clusterCount).toBe(1);
    expect(preview.indicatorCount).toBe(2);
  });
});
