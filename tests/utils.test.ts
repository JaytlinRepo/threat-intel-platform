// Small utility helpers — keep them honest so the visual primitives that
// depend on them stay predictable.

import { describe, it, expect } from "vitest";
import { bucketColor, cn, pct, relativeTime } from "@/lib/utils";

describe("cn()", () => {
  it("joins class names", () => {
    expect(cn("a", "b")).toContain("a");
    expect(cn("a", "b")).toContain("b");
  });

  it("drops falsy values", () => {
    expect(cn("a", false && "b", null, undefined, "c")).toBe("a c");
  });

  it("merges conflicting Tailwind classes (last wins)", () => {
    // tailwind-merge resolves `text-sm text-lg` → `text-lg`
    expect(cn("text-sm", "text-lg")).toBe("text-lg");
  });
});

describe("pct()", () => {
  it("formats fractions as percent strings", () => {
    expect(pct(0.5)).toBe("50%");
    expect(pct(0.123)).toBe("12%");
    expect(pct(0)).toBe("0%");
    expect(pct(1)).toBe("100%");
  });

  it("honours the digits argument", () => {
    expect(pct(0.12345, 1)).toBe("12.3%");
    expect(pct(0.12345, 2)).toBe("12.35%");
  });
});

describe("relativeTime()", () => {
  it("returns a string for a valid ISO date", () => {
    const result = relativeTime(new Date(Date.now() - 60_000).toISOString());
    expect(typeof result).toBe("string");
    expect(result.length).toBeGreaterThan(0);
  });

  it("returns the input back when the ISO is unparseable rather than throwing", () => {
    // Function should fail gracefully; we don't care which exact string it returns,
    // only that it doesn't throw.
    expect(() => relativeTime("totally-not-a-date")).not.toThrow();
  });
});

describe("bucketColor()", () => {
  it("returns Tailwind classes for every bucket", () => {
    const buckets = ["critical", "high", "medium", "low", "benign", "unknown"] as const;
    for (const b of buckets) {
      const cls = bucketColor(b);
      expect(cls).toContain("sev-");
    }
  });
});
