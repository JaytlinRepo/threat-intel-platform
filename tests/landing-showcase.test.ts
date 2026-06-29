import { describe, expect, it } from "vitest";
import { buildLandingShowcase } from "@/lib/landing-showcase";
import { REF } from "@/lib/reference-iocs";

describe("buildLandingShowcase", () => {
  it("uses the seeded APT29 flagship indicator and computed verdict", () => {
    const showcase = buildLandingShowcase();

    expect(showcase.flagship.value).toBe(REF.apt29C2);
    expect(showcase.flagship.threatGroupName).toBe("APT29");
    expect(showcase.flagship.score).toBeGreaterThan(500);
    expect(showcase.flagship.factors.length).toBeGreaterThan(0);
    expect(showcase.flagship.evidenceCount).toBeGreaterThan(0);
  });

  it("lists real connector pull volumes and platform surfaces", () => {
    const showcase = buildLandingShowcase();

    expect(showcase.ingestFeeds.length).toBe(4);
    expect(showcase.ingestFeeds[0]?.records24h).toBeGreaterThan(0);
    expect(showcase.surfaces.some((surface) => surface.id === "dashboards")).toBe(true);
    expect(showcase.surfaces.some((surface) => surface.id === "connectors")).toBe(true);
    expect(showcase.dispositionControls.length).toBeGreaterThan(0);
  });
});
