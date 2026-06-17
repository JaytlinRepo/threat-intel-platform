import { describe, it, expect } from "vitest";
import {
  hasMeaningfulClusterGrouping,
  sharedPatternAcrossIndicators,
} from "@/lib/cluster-patterns";
import { makeIndicator } from "./fixtures";

describe("cluster-patterns", () => {
  it("requires a pattern dimension or paired activity context for custom rules", () => {
    expect(hasMeaningfulClusterGrouping(["shared_activity_class"])).toBe(false);
    expect(
      hasMeaningfulClusterGrouping(["shared_activity_class", "internal_observation"])
    ).toBe(true);
    expect(hasMeaningfulClusterGrouping(["shared_threat_group", "shared_activity_class"])).toBe(
      true
    );
  });

  it("detects a tag shared across all indicators", () => {
    const items = [
      makeIndicator({ id: "i1", tags: ["icedid", "c2"] }),
      makeIndicator({ id: "i2", tags: ["icedid"] }),
      makeIndicator({ id: "i3", tags: ["icedid", "staging"] }),
    ];
    expect(sharedPatternAcrossIndicators(items)?.kind).toBe("tag");
    expect(sharedPatternAcrossIndicators(items)?.id).toBe("icedid");
  });

  it("returns null when indicators only share activity class", () => {
    const items = [
      makeIndicator({ id: "i1", activityClass: "c2" }),
      makeIndicator({ id: "i2", activityClass: "c2" }),
    ];
    expect(sharedPatternAcrossIndicators(items)).toBeNull();
  });
});
