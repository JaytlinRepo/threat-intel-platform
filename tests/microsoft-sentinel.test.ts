import { describe, expect, it } from "vitest";
import { microsoftSentinelAdapter } from "@/lib/connectors/microsoft-sentinel";

describe("microsoftSentinelAdapter", () => {
  it("returns fixture workspace observations when unconfigured", async () => {
    const result = await microsoftSentinelAdapter.pull({
      tenantId: "tenant_test",
      config: {},
      workspaceId: "ws_test",
      inventoryIndicators: [{ type: "ip", value: "203.0.113.10" }],
    });

    expect(result.claims).toHaveLength(0);
    expect(result.workspaceObservations?.length).toBeGreaterThan(0);
    expect(result.workspaceObservations?.[0]?.workspaceId).toBe("ws_test");
  });
});
