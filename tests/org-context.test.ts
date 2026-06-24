import { describe, expect, it } from "vitest";
import { correlateIndicatorToAssets } from "@/lib/org-context";
import { seedTenantAssets } from "@/lib/seed-org-assets";
import { REF } from "@/lib/reference-iocs";
import { makeIndicator } from "./fixtures";

describe("correlateIndicatorToAssets", () => {
  it("matches OAuth phishing domain to Entra identity asset", () => {
    const indicator = makeIndicator({
      type: "domain",
      value: REF.nobeliumPhishDomain,
      tags: ["oauth-phish", "microsoft-identity"],
      activityClass: "phishing_infrastructure",
    });
    const ctx = correlateIndicatorToAssets(indicator, seedTenantAssets);
    expect(ctx.matchedAssets.some((m) => m.asset.id === "asset_entra_finance")).toBe(true);
    expect(ctx.criticalServiceHit).toBe(true);
  });

  it("matches internal C2 beacon to finance VLAN", () => {
    const indicator = makeIndicator({
      type: "ip",
      value: REF.apt29C2,
      activityClass: "c2",
      internalObservation: true,
      tags: ["beacon"],
    });
    const ctx = correlateIndicatorToAssets(indicator, seedTenantAssets);
    expect(ctx.matchedAssets.some((m) => m.asset.id === "asset_finance_vlan")).toBe(true);
  });

  it("matches mass scanner to perimeter asset", () => {
    const indicator = makeIndicator({
      type: "ip",
      value: REF.censysScanner,
      activityClass: "scanning",
      isMassScanner: true,
      internalObservation: true,
      tags: ["greynoise-benign"],
    });
    const ctx = correlateIndicatorToAssets(indicator, seedTenantAssets);
    expect(ctx.matchedAssets.some((m) => m.asset.id === "asset_perimeter")).toBe(true);
  });
});
