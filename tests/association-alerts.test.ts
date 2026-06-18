import { describe, expect, it } from "vitest";
import { buildAssociationAlerts, alertNoveltyLabel } from "@/lib/association-alerts";
import { discoverAssociations } from "@/lib/cluster-discovery";
import { seedEvidence, seedIndicators, seedSources } from "@/lib/seed";

const sources = Object.fromEntries(seedSources.map((s) => [s.id, s]));

describe("buildAssociationAlerts", () => {
  it("returns scored alerts from discovery engine", () => {
    const discoveries = discoverAssociations(seedIndicators, seedEvidence, sources);
    expect(discoveries.length).toBeGreaterThan(0);

    const alerts = buildAssociationAlerts(seedIndicators, seedEvidence, sources, {
      minScore: 0.3,
      limit: 5,
    });
    expect(alerts.length).toBeGreaterThan(0);
    for (const a of alerts) {
      expect(a.headline).toBeTruthy();
      expect(a.bridge).toBeTruthy();
      expect(a.indicatorIds.length).toBeGreaterThanOrEqual(2);
      expect(a.href).toMatch(/^\/workbench\/indicators\?selected=/);
    }
  });

  it("labels novelty kinds", () => {
    expect(alertNoveltyLabel("graph_path")).toBe("Hidden graph path");
    expect(alertNoveltyLabel("cross_dimension")).toBe("Cross-dimension convergence");
  });
});
