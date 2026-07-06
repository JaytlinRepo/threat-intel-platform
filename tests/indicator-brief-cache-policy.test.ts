import { describe, expect, it } from "vitest";
import { shouldReuseCachedBrief } from "@/lib/indicator-brief-cache-policy";

describe("shouldReuseCachedBrief", () => {
  it("reuses any cache when Azure is not configured", () => {
    expect(shouldReuseCachedBrief("deterministic", "deterministic", false)).toBe(true);
  });

  it("skips deterministic cache when Azure is configured", () => {
    expect(shouldReuseCachedBrief("deterministic", "deterministic", true)).toBe(false);
  });

  it("reuses azure-sourced cache when Azure is configured", () => {
    expect(shouldReuseCachedBrief("azure", "deterministic", true)).toBe(true);
    expect(shouldReuseCachedBrief("deterministic", "azure", true)).toBe(true);
  });
});
