import { describe, it, expect, beforeEach } from "vitest";
import { useStore } from "@/lib/store";
import { createEmptyTenantData } from "@/lib/tenant-bootstrap";
import { isIntelligenceSurfaceEmpty } from "@/lib/intelligence-preview";

describe("intelligence preview", () => {
  beforeEach(() => {
    useStore.setState(createEmptyTenantData());
  });

  it("detects an empty intelligence surface", () => {
    expect(
      isIntelligenceSurfaceEmpty({
        threatGroups: [],
        indicators: [],
      })
    ).toBe(true);
    expect(
      isIntelligenceSurfaceEmpty({
        threatGroups: [{ id: "tg_x" }],
        indicators: [],
      })
    ).toBe(false);
  });

  it("seeds preview intel when the surface is empty", () => {
    useStore.getState().seedIntelligencePreview();
    const s = useStore.getState();
    expect(s.threatGroups.length).toBeGreaterThan(0);
    expect(s.indicators.length).toBeGreaterThan(0);
    expect(s.evidence.length).toBeGreaterThan(0);
    expect(s.intelligenceRequirements.length).toBeGreaterThan(0);
    expect(s.clusterDefinitions.length).toBeGreaterThan(0);
    expect(s.intelligencePreviewActive).toBe(true);
  });

  it("does not overwrite existing intel", () => {
    useStore.setState({
      threatGroups: [{ id: "tg_custom", canonicalName: "Custom", aliases: [], active: true, motivation: "espionage", origin: "unknown" }],
    });
    useStore.getState().seedIntelligencePreview();
    expect(useStore.getState().threatGroups).toHaveLength(1);
    expect(useStore.getState().threatGroups[0]?.id).toBe("tg_custom");
  });
});
