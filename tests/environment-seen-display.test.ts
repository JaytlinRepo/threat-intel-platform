import { describe, expect, it } from "vitest";
import {
  ENVIRONMENT_SEEN_TOOLTIP,
  environmentSeenScopeLabel,
  formatEnvironmentSeenRange,
} from "@/lib/environment-seen-display";

describe("environment-seen-display", () => {
  it("formats first and last range", () => {
    const text = formatEnvironmentSeenRange({
      inEnvironment: true,
      firstSeenAt: "2026-06-01T08:00:00.000Z",
      lastSeenAt: "2026-06-15T08:00:00.000Z",
    });
    expect(text).toBeTruthy();
    expect(text).toContain("→");
  });

  it("labels hub vs participant scope", () => {
    expect(environmentSeenScopeLabel(true)).toContain("partner");
    expect(environmentSeenScopeLabel(false)).toContain("workspace");
  });

  it("documents vendor exclusion in tooltip", () => {
    expect(ENVIRONMENT_SEEN_TOOLTIP).toContain("vendor");
  });
});
