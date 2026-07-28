import { describe, expect, it } from "vitest";
import {
  applyTenantAssets,
  assetIdForExternalId,
} from "@/lib/connectors/apply-tenant-assets";
import { seedTenantAssets } from "@/lib/seed-org-assets";

describe("applyTenantAssets", () => {
  it("derives a stable logical id from externalId (tenant-agnostic by design)", () => {
    expect(assetIdForExternalId("snow_fixture_asset_web_01")).toBe(
      "asset_snow_fixture_asset_web_01"
    );
    expect(assetIdForExternalId("snow_fixture_asset_web_01")).toBe(
      assetIdForExternalId("snow_fixture_asset_web_01")
    );
  });

  it("merges incoming CMDB rows into tenant inventory", () => {
    const result = applyTenantAssets({
      existing: seedTenantAssets.slice(0, 1),
      incoming: [
        {
          externalId: "ci_new",
          name: "Payments API",
          kind: "application",
          exposure: "internet",
          criticality: "critical",
          businessService: "Treasury",
          matchKeys: ["payments.example.com"],
        },
      ],
      externalSource: "servicenow_cmdb",
    });

    expect(result.created).toBe(1);
    expect(result.assets.some((a) => a.name === "Payments API")).toBe(true);
  });

  it("dedups by externalId even when the local id differs", () => {
    const existing = [
      {
        id: "asset_legacy_seed",
        name: "Old name",
        kind: "server" as const,
        exposure: "internal" as const,
        criticality: "routine" as const,
        businessService: "Ops",
        matchKeys: ["old.example.com"],
        externalId: "snow_sys_abc",
      },
    ];

    const first = applyTenantAssets({
      existing,
      incoming: [
        {
          externalId: "snow_sys_abc",
          name: "New name",
          kind: "server",
          exposure: "internet",
          criticality: "elevated",
          businessService: "Ops",
          matchKeys: ["new.example.com"],
        },
      ],
      externalSource: "servicenow_cmdb",
    });

    expect(first.created).toBe(0);
    expect(first.updated).toBe(1);
    expect(first.assets).toHaveLength(1);
    expect(first.assets[0]!.id).toBe("asset_legacy_seed");
    expect(first.assets[0]!.name).toBe("New name");

    const second = applyTenantAssets({
      existing: first.assets,
      incoming: [
        {
          externalId: "snow_sys_abc",
          name: "New name",
          kind: "server",
          exposure: "internet",
          criticality: "elevated",
          businessService: "Ops",
          matchKeys: ["new.example.com"],
        },
      ],
    });
    expect(second.created).toBe(0);
    expect(second.updated).toBe(0);
    expect(second.assets).toHaveLength(1);
  });
});
