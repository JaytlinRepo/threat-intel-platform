import { describe, it, expect } from "vitest";
import { indicatorDescription } from "@/lib/indicator-description";
import { makeIndicator, makeThreatGroup } from "./fixtures";

describe("indicatorDescription", () => {
  it("returns stored description when present", () => {
    const text = indicatorDescription(
      makeIndicator({ description: "Known C2 for finance beacons." })
    );
    expect(text).toBe("Known C2 for finance beacons.");
  });

  it("synthesizes a fallback from activity and attribution", () => {
    const text = indicatorDescription(
      makeIndicator({
        value: "203.0.113.10",
        activityClass: "c2",
        threatGroupIds: ["tg_apt29"],
        internalObservation: true,
        internalObservationCount: 5,
      }),
      [makeThreatGroup({ id: "tg_apt29", canonicalName: "APT29" })]
    );
    expect(text).toContain("203.0.113.10");
    expect(text).toContain("APT29");
    expect(text).toContain("Observed internally");
  });
});
