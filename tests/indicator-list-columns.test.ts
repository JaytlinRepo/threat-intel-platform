import { describe, expect, it } from "vitest";
import {
  INDICATOR_LIST_DEFAULT_VISIBLE,
  moveIndicatorListColumn,
  normalizeVisibleColumns,
  toggleIndicatorListColumn,
} from "@/lib/indicator-list-columns";

describe("indicator list columns", () => {
  it("normalizes stored columns and always keeps value", () => {
    expect(normalizeVisibleColumns(["type", "score"])).toEqual(["value", "type", "score"]);
    expect(normalizeVisibleColumns(null)).toEqual([...INDICATOR_LIST_DEFAULT_VISIBLE]);
  });

  it("toggles optional columns without removing value", () => {
    const base = [...INDICATOR_LIST_DEFAULT_VISIBLE];
    const withActivity = toggleIndicatorListColumn(base, "activity");
    expect(withActivity).toContain("activity");
    const withoutScore = toggleIndicatorListColumn(withActivity, "score");
    expect(withoutScore).not.toContain("score");
    expect(withoutScore).toContain("value");
    expect(toggleIndicatorListColumn(base, "value")).toEqual(base);
  });

  it("reorders visible columns without moving value", () => {
    const cols: typeof INDICATOR_LIST_DEFAULT_VISIBLE = [
      "value",
      "type",
      "state",
      "source",
      "observed",
      "score",
    ];
    const moved = moveIndicatorListColumn(cols, "score", "up");
    expect(moved).toEqual(["value", "type", "state", "source", "score", "observed"]);
    expect(moveIndicatorListColumn(cols, "value", "up")).toEqual(cols);
  });
});
