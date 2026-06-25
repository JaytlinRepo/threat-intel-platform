import { describe, expect, it } from "vitest";
import { servicenowCmdbAdapter } from "@/lib/connectors/servicenow-cmdb";

describe("servicenowCmdbAdapter", () => {
  it("returns fixture assets when unconfigured", async () => {
    const result = await servicenowCmdbAdapter.pull({
      tenantId: "tenant_test",
      config: {},
    });

    expect(result.claims).toHaveLength(0);
    expect(result.tenantAssets?.length).toBeGreaterThan(0);
    expect(result.tenantAssets?.[0]?.businessService).toBeTruthy();
  });
});
