import { describe, expect, it } from "vitest";
import {
  customerConnectionLabel,
  customerConnectionState,
  customerOutcomeLine,
} from "@/lib/integrations/connection-state";
import type { Integration } from "@/lib/types";

function baseIntegration(overrides: Partial<Integration> = {}): Integration {
  return {
    id: "int_1",
    kind: "defender_xdr",
    category: "detection_response",
    displayName: "Microsoft Defender XDR",
    vendor: "Microsoft",
    status: "healthy",
    authConfigured: true,
    pushCount24h: 0,
    pullCount24h: 0,
    errorCount24h: 3,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    createdBy: "user_1",
    ...overrides,
  };
}

describe("customerConnectionState", () => {
  it("returns setup_needed when credentials are missing", () => {
    expect(customerConnectionState(baseIntegration({ authConfigured: false }))).toBe("setup_needed");
    expect(customerConnectionLabel("setup_needed")).toBe("Finish setup");
  });

  it("returns paused when integration is paused", () => {
    expect(customerConnectionState(baseIntegration({ status: "paused" }))).toBe("paused");
  });

  it("returns sharing when there is recent activity", () => {
    expect(
      customerConnectionState(
        baseIntegration({ pushCount24h: 5, lastPushAt: new Date().toISOString() })
      )
    ).toBe("sharing");
  });

  it("returns connected when configured but no activity yet", () => {
    expect(customerConnectionState(baseIntegration())).toBe("connected");
  });

  it("does not surface internal error counts in outcome copy", () => {
    const line = customerOutcomeLine(baseIntegration({ errorCount24h: 9, status: "degraded" }));
    expect(line).not.toMatch(/error/i);
    expect(line).toContain("Intellescope");
  });
});
