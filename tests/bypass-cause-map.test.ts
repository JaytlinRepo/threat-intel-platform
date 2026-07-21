import { describe, expect, it } from "vitest";
import { mapNativeBypassCause } from "@/lib/connectors/bypass-cause-map";
import type { BypassCause } from "@/lib/types";

describe("mapNativeBypassCause", () => {
  const mapping: Record<string, BypassCause> = {
    NOT_DEPLOYED: "deployment_failure",
    "policy allow": "policy_override",
  };

  it("returns undefined when native cause is missing", () => {
    expect(mapNativeBypassCause(undefined, mapping)).toBeUndefined();
    expect(mapNativeBypassCause("  ", mapping)).toBeUndefined();
  });

  it("prefers exact mapping keys", () => {
    expect(mapNativeBypassCause("NOT_DEPLOYED", mapping)).toBe("deployment_failure");
  });

  it("matches normalized mapping keys", () => {
    expect(mapNativeBypassCause("Policy Allow", mapping)).toBe("policy_override");
  });

  it("accepts platform taxonomy strings directly", () => {
    expect(mapNativeBypassCause("coverage_gap", undefined)).toBe("coverage_gap");
  });

  it("returns undefined for unmapped vendor codes (no invented control_failure)", () => {
    expect(mapNativeBypassCause("WEIRD_VENDOR_CODE_99", mapping)).toBeUndefined();
  });
});
