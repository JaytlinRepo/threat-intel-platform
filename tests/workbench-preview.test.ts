import { describe, it, expect, beforeEach } from "vitest";
import { useStore } from "@/lib/store";
import { createEmptyTenantData } from "@/lib/tenant-bootstrap";
import { workbenchPreviewPatch } from "@/lib/workbench-preview";

describe("workbench preview", () => {
  beforeEach(() => {
    useStore.setState(createEmptyTenantData());
  });

  it("builds a full patch for an empty tenant", () => {
    const patch = workbenchPreviewPatch({
      threatGroups: [],
      indicators: [],
      cases: [],
      watchlists: [],
      dispositions: [],
      events: [],
      savedSearches: [],
    });
    expect(patch).not.toBeNull();
    expect(patch!.indicators!.length).toBeGreaterThan(0);
    expect(patch!.cases!.length).toBeGreaterThan(0);
    expect(patch!.watchlists!.length).toBeGreaterThan(0);
    expect(patch!.savedSearches!.length).toBeGreaterThan(0);
  });

  it("returns null when all workbench slices are populated", async () => {
    await useStore.getState().loadDemoDataset();
    const s = useStore.getState();
    const patch = workbenchPreviewPatch({
      threatGroups: s.threatGroups,
      indicators: s.indicators,
      cases: s.cases,
      watchlists: s.watchlists,
      dispositions: s.dispositions,
      events: s.events,
      savedSearches: s.savedSearches,
    });
    expect(patch).toBeNull();
  });

  it("fills only missing slices when intel already exists", () => {
    useStore.getState().seedIntelligencePreview();
    const s = useStore.getState();
    expect(s.indicators.length).toBeGreaterThan(0);
    expect(s.cases).toHaveLength(0);

    useStore.getState().seedWorkbenchPreview();
    const after = useStore.getState();
    expect(after.cases.length).toBeGreaterThan(0);
    expect(after.watchlists.length).toBeGreaterThan(0);
    expect(after.workbenchPreviewActive).toBe(true);
  });

  it("does not overwrite existing cases", () => {
    useStore.setState({
      cases: [
        {
          id: "case_custom",
          title: "Custom case",
          status: "open",
          severity: "elevated",
          assignedTo: "u_priya",
          createdAt: new Date().toISOString(),
          intelligenceRequirementIds: [],
          indicatorIds: [],
          summary: "",
          notes: [],
          actions: [],
          timeline: [],
        },
      ],
    });
    useStore.getState().seedWorkbenchPreview();
    expect(useStore.getState().cases).toHaveLength(1);
    expect(useStore.getState().cases[0]?.id).toBe("case_custom");
  });
});
