/**
 * TenantAsset persistence — upserts must use the composite PK (tenantId, id).
 * Global-by-id upserts collide across tenants under FORCE RLS (decisions §47).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { tenantAsset } = vi.hoisted(() => ({
  tenantAsset: {
    findMany: vi.fn(),
    upsert: vi.fn(),
  },
}));

vi.mock("@/lib/db/transaction-context", () => ({
  getDb: () => ({ tenantAsset }),
}));

describe("upsertTenantAssetsFromPull", () => {
  beforeEach(() => {
    // setup.ts → store → actions eagerly loads this module against the real
    // getDb; reset so the vi.mock below rebinds on the next dynamic import.
    vi.resetModules();
    vi.clearAllMocks();
    tenantAsset.findMany.mockResolvedValue([]);
    tenantAsset.upsert.mockResolvedValue({});
  });

  it("upserts on tenantId_id so two tenants can share a logical asset id", async () => {
    const { upsertTenantAssetsFromPull } = await import(
      "@/lib/persistence/repositories/tenant-assets"
    );

    const incoming = [
      {
        externalId: "snow_fixture_asset_web_01",
        name: "Web-01",
        kind: "server" as const,
        exposure: "internet" as const,
        criticality: "elevated" as const,
        businessService: "Edge",
        matchKeys: ["web-01.example.com"],
      },
    ];

    await upsertTenantAssetsFromPull(
      { tenantId: "tenant_a", actorId: "user_a" },
      { incoming, externalSource: "servicenow_cmdb" }
    );
    await upsertTenantAssetsFromPull(
      { tenantId: "tenant_b", actorId: "user_b" },
      { incoming, externalSource: "servicenow_cmdb" }
    );

    expect(tenantAsset.upsert).toHaveBeenCalledTimes(2);
    expect(tenantAsset.upsert.mock.calls[0]![0].where).toEqual({
      tenantId_id: {
        tenantId: "tenant_a",
        id: "asset_snow_fixture_asset_web_01",
      },
    });
    expect(tenantAsset.upsert.mock.calls[1]![0].where).toEqual({
      tenantId_id: {
        tenantId: "tenant_b",
        id: "asset_snow_fixture_asset_web_01",
      },
    });
    expect(tenantAsset.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ tenantId: "tenant_a" }),
      })
    );
  });
});
