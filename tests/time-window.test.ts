import { describe, expect, it } from "vitest";
import {
  describeTimeWindow,
  isWithinWindow,
  parseTimeWindow,
} from "@/lib/time-window";

describe("parseTimeWindow", () => {
  it("parses explicit last/past N <unit>", () => {
    expect(parseTimeWindow("cobalt strike in the last 24 hours")).toEqual({
      sinceHours: 24,
      label: "last 24 hours",
    });
    expect(parseTimeWindow("show me the past 3 days")).toEqual({
      sinceHours: 72,
      label: "last 3 days",
    });
    expect(parseTimeWindow("previous 2 weeks")).toEqual({
      sinceHours: 336,
      label: "last 2 weeks",
    });
    expect(parseTimeWindow("last 6 months")).toEqual({
      sinceHours: 24 * 30 * 6,
      label: "last 6 months",
    });
  });

  it("handles number words and implicit singular", () => {
    expect(parseTimeWindow("in the last three days")?.sinceHours).toBe(72);
    expect(parseTimeWindow("past week")).toEqual({ sinceHours: 168, label: "last 1 week" });
    expect(parseTimeWindow("last hour")).toEqual({ sinceHours: 1, label: "last 1 hour" });
  });

  it("maps single-day phrasing to the 24-hour label analysts expect", () => {
    expect(parseTimeWindow("last day")).toEqual({ sinceHours: 24, label: "last 24 hours" });
    expect(parseTimeWindow("what happened today")).toEqual({
      sinceHours: 24,
      label: "last 24 hours",
    });
    expect(parseTimeWindow("last 1 day")).toEqual({ sinceHours: 24, label: "last 24 hours" });
  });

  it("parses shorthand like 24h, 72 hrs, 30d, 2w", () => {
    expect(parseTimeWindow("24h")?.sinceHours).toBe(24);
    expect(parseTimeWindow("72 hrs")?.sinceHours).toBe(72);
    expect(parseTimeWindow("30d")?.sinceHours).toBe(720);
    expect(parseTimeWindow("2w")?.sinceHours).toBe(336);
  });

  it("recognizes this-week / this-month / recently idioms", () => {
    expect(parseTimeWindow("this week")?.sinceHours).toBe(168);
    expect(parseTimeWindow("this month")?.sinceHours).toBe(720);
    expect(parseTimeWindow("recent activity")?.sinceHours).toBe(168);
  });

  it("returns null when no window is expressed", () => {
    expect(parseTimeWindow("tell me about cobalt strike")).toBeNull();
    expect(parseTimeWindow("what is 8.8.8.8")).toBeNull();
  });
});

describe("describeTimeWindow", () => {
  it("inverts hour counts into readable phrases", () => {
    expect(describeTimeWindow(24)).toBe("last 24 hours");
    expect(describeTimeWindow(6)).toBe("last 6 hours");
    expect(describeTimeWindow(72)).toBe("last 3 days");
    expect(describeTimeWindow(336)).toBe("last 2 weeks");
    expect(describeTimeWindow(24 * 30 * 3)).toBe("last 3 months");
    expect(describeTimeWindow(0)).toBe("all time");
  });
});

describe("isWithinWindow", () => {
  const now = Date.parse("2026-07-17T12:00:00.000Z");

  it("includes timestamps inside the window and excludes older ones", () => {
    expect(isWithinWindow("2026-07-17T00:00:00.000Z", 24, now)).toBe(true); // 12h ago
    expect(isWithinWindow("2026-07-15T00:00:00.000Z", 24, now)).toBe(false); // ~60h ago
  });

  it("treats missing or unparseable timestamps as not-in-window", () => {
    expect(isWithinWindow(undefined, 24, now)).toBe(false);
    expect(isWithinWindow("", 24, now)).toBe(false);
    expect(isWithinWindow("not a date", 24, now)).toBe(false);
  });
});
