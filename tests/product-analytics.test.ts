import { describe, expect, it } from "vitest";
import {
  isLookupAnalyticsKind,
  sanitizeAnalyticsPath,
  sanitizeAnalyticsTarget,
  sessionDurationMs,
} from "@/lib/ide/product-analytics";

describe("product analytics helpers", () => {
  it("accepts known event kinds only", () => {
    expect(isLookupAnalyticsKind("page_view")).toBe(true);
    expect(isLookupAnalyticsKind("click")).toBe(true);
    expect(isLookupAnalyticsKind("sign_out")).toBe(true);
    expect(isLookupAnalyticsKind("mouse_move")).toBe(false);
  });

  it("sanitizes paths and targets", () => {
    expect(sanitizeAnalyticsPath("lookup/home")).toBe("/lookup/home");
    expect(sanitizeAnalyticsPath("/lookup")).toBe("/lookup");
    expect(sanitizeAnalyticsTarget("  Open  History  ")).toBe("Open History");
    expect(sanitizeAnalyticsTarget("x".repeat(200))?.length).toBe(120);
  });

  it("computes session duration from end or last seen", () => {
    const startedAt = new Date("2026-07-13T12:00:00.000Z");
    expect(
      sessionDurationMs({
        startedAt,
        endedAt: new Date("2026-07-13T12:05:00.000Z"),
        lastSeenAt: new Date("2026-07-13T12:04:00.000Z"),
      })
    ).toBe(5 * 60 * 1000);

    expect(
      sessionDurationMs({
        startedAt,
        endedAt: null,
        lastSeenAt: new Date("2026-07-13T12:02:30.000Z"),
      })
    ).toBe(150 * 1000);
  });
});
