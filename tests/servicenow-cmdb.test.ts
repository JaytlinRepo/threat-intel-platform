import { afterEach, describe, expect, it, vi } from "vitest";
import { servicenowCmdbAdapter } from "@/lib/connectors/servicenow-cmdb";

describe("servicenowCmdbAdapter", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("returns fixture assets when unconfigured", async () => {
    const result = await servicenowCmdbAdapter.pull({
      tenantId: "tenant_test",
      config: {},
    });

    expect(result.claims).toHaveLength(0);
    expect(result.tenantAssets?.length).toBeGreaterThan(0);
    expect(result.tenantAssets?.[0]?.businessService).toBeTruthy();
  });

  it("pages past the 200-CI sysparm_limit using offset", async () => {
    const page1 = Array.from({ length: 200 }, (_, i) => ({
      sys_id: `ci_${i}`,
      name: `Host ${i}`,
      sys_class_name: "cmdb_ci_server",
      u_business_service: "Ops",
      u_exposure: "internal",
      u_criticality: "routine",
    }));
    const page2 = [
      {
        sys_id: "ci_200",
        name: "Host 200",
        sys_class_name: "cmdb_ci_server",
        u_business_service: "Ops",
        u_exposure: "internal",
        u_criticality: "routine",
      },
    ];

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ result: page1 }), { status: 200 })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ result: page2 }), { status: 200 })
      );
    vi.stubGlobal("fetch", fetchMock);

    const result = await servicenowCmdbAdapter.pull({
      tenantId: "tenant_test",
      config: {
        instanceUrl: "https://example.service-now.com",
        username: "api",
        password: "secret",
      },
      fetch: fetchMock as unknown as typeof fetch,
    });

    expect(result.tenantAssets).toHaveLength(201);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0]![0])).toContain("sysparm_offset=0");
    expect(String(fetchMock.mock.calls[1]![0])).toContain("sysparm_offset=200");
  });
});
