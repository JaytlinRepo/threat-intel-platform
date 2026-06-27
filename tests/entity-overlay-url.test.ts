import { describe, expect, it } from "vitest";
import {
  OVERLAY_INDICATOR_QUERY_PARAM,
  OVERLAY_INDICATOR_TAB_PARAM,
  applyIndicatorOverlayToSearchParams,
  indicatorIdFromSearchParams,
  indicatorTabFromSearchParams,
  overlayIndicatorHref,
  usesLegacyIndicatorSelectedParam,
  WORKBENCH_INDICATORS_PATH,
} from "@/lib/entity-overlay-url";

describe("entity-overlay-url", () => {
  it("reads indicator param on any path", () => {
    const sp = new URLSearchParams("indicator=ind_001&q=c2");
    expect(indicatorIdFromSearchParams(sp, "/dashboards/live")).toBe("ind_001");
  });

  it("reads legacy selected only on workbench indicators", () => {
    const sp = new URLSearchParams("selected=ind_002");
    expect(indicatorIdFromSearchParams(sp, WORKBENCH_INDICATORS_PATH)).toBe("ind_002");
    expect(indicatorIdFromSearchParams(sp, "/workbench/groups")).toBeNull();
  });

  it("prefers indicator param over legacy selected", () => {
    const sp = new URLSearchParams("indicator=ind_a&selected=ind_b");
    expect(indicatorIdFromSearchParams(sp, WORKBENCH_INDICATORS_PATH)).toBe("ind_a");
  });

  it("migrates legacy selected to indicator param", () => {
    const sp = new URLSearchParams("selected=ind_003&q=foo");
    expect(usesLegacyIndicatorSelectedParam(sp, WORKBENCH_INDICATORS_PATH)).toBe(true);
    const next = applyIndicatorOverlayToSearchParams(sp, "ind_003", WORKBENCH_INDICATORS_PATH);
    expect(next.get(OVERLAY_INDICATOR_QUERY_PARAM)).toBe("ind_003");
    expect(next.has("selected")).toBe(false);
    expect(next.get("q")).toBe("foo");
  });

  it("clears indicator param when overlay closes", () => {
    const sp = new URLSearchParams("indicator=ind_004&q=bar");
    const next = applyIndicatorOverlayToSearchParams(sp, null, "/dashboards/live");
    expect(next.has(OVERLAY_INDICATOR_QUERY_PARAM)).toBe(false);
    expect(next.get("q")).toBe("bar");
  });

  it("builds href preserving unrelated query params", () => {
    const sp = new URLSearchParams("q=c2");
    expect(overlayIndicatorHref(WORKBENCH_INDICATORS_PATH, sp, "ind_005")).toBe(
      `${WORKBENCH_INDICATORS_PATH}?q=c2&indicator=ind_005`
    );
  });

  it("sets and reads indicator tab param", () => {
    const sp = new URLSearchParams("indicator=ind_006");
    const next = applyIndicatorOverlayToSearchParams(sp, "ind_006", "/dashboards/live", {
      tab: "reports",
    });
    expect(next.get(OVERLAY_INDICATOR_TAB_PARAM)).toBe("reports");
    expect(indicatorTabFromSearchParams(next)).toBe("reports");
  });

  it("clears indicator tab when overlay closes", () => {
    const sp = new URLSearchParams("indicator=ind_007&indicatorTab=reports");
    const next = applyIndicatorOverlayToSearchParams(sp, null, "/dashboards/live");
    expect(next.has(OVERLAY_INDICATOR_TAB_PARAM)).toBe(false);
  });
});
