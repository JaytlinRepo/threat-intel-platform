import { describe, expect, it } from "vitest";
import { applyTenantAssets } from "@/lib/connectors/apply-tenant-assets";
import { seedTenantAssets } from "@/lib/seed-org-assets";

describe("applyTenantAssets", () => {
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
});
