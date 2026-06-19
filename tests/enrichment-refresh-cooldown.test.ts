import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  assertManualRefreshAllowed,
  canManualRefreshNow,
  EnrichmentRefreshCooldownError,
  manualRefreshCooldownMs,
  nextManualRefreshAt,
} from "@/lib/enrichment/refresh-cooldown";

describe("manual enrichment refresh cooldown", () => {
  const env = process.env;

  beforeEach(() => {
    process.env = { ...env, ENRICHMENT_MANUAL_REFRESH_COOLDOWN_HOURS: "24" };
  });

  afterEach(() => {
    process.env = env;
  });

  it("allows refresh when never refreshed before", () => {
    expect(canManualRefreshNow(undefined)).toBe(true);
    expect(() => assertManualRefreshAllowed(undefined)).not.toThrow();
  });

  it("blocks refresh within the cooldown window", () => {
    const last = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    expect(canManualRefreshNow(last)).toBe(false);
    expect(() => assertManualRefreshAllowed(last)).toThrow(EnrichmentRefreshCooldownError);
  });

  it("allows refresh after the cooldown window", () => {
    const last = new Date(Date.now() - manualRefreshCooldownMs() - 1000).toISOString();
    expect(canManualRefreshNow(last)).toBe(true);
    const next = nextManualRefreshAt(last);
    expect(next).not.toBeNull();
    expect(next!.getTime()).toBeLessThanOrEqual(Date.now());
  });
});
