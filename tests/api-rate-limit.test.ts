import { describe, expect, it } from "vitest";
import { checkApiRateLimit, resetApiRateLimitsForTests } from "@/lib/api/rate-limit";

describe("checkApiRateLimit", () => {
  it("allows requests under the limit", () => {
    resetApiRateLimitsForTests();
    process.env.API_RATE_LIMIT_PER_MINUTE = "3";
    expect(checkApiRateLimit("key_a")).toBe(true);
    expect(checkApiRateLimit("key_a")).toBe(true);
    expect(checkApiRateLimit("key_a")).toBe(true);
    expect(checkApiRateLimit("key_a")).toBe(false);
    expect(checkApiRateLimit("key_b")).toBe(true);
    delete process.env.API_RATE_LIMIT_PER_MINUTE;
  });
});
