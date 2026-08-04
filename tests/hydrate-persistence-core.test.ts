import { describe, it, expect, beforeEach } from "vitest";
import { useStore } from "@/lib/store";
import { createEmptyTenantData } from "@/lib/tenant-bootstrap";
import type { TenantHydrationPayload } from "@/lib/persistence/types";

function makeEmptySnapshotPayload(tenantId = "tenant_test"): TenantHydrationPayload {
  const empty = createEmptyTenantData();
  return {
    tenantId,
    tenantName: "Test tenant",
    tenantSubscriptionId: "sub_test",
    tenantRegion: "eastus",
    snapshot: {
      users: empty.users,
      indicators: [],
      evidence: [],
      cases: [],
      integrations: [],
      integrationSyncEvents: [],
      events: [],
      audit: [],
      servicePrincipals: [],
      webhooks: [],
      savedSearches: [],
      watchlists: [],
      threatGroups: [],
      sources: [],
      intelligenceRequirements: [],
      dispositions: [],
      tenantAssets: [],
      workspaces: [],
      workspaceObservations: [],
      campaigns: [],
      vulnerabilities: [],
      indicatorCveLinks: [],
    },
  };
}

describe("hydratePersistenceCore", () => {
  beforeEach(() => {
    useStore.setState({
      ...createEmptyTenantData(),
      intelligencePreviewActive: false,
      workbenchPreviewActive: false,
    });
  });

  it("replaces preview leftovers with empty DB slices and clears preview flags", () => {
    useStore.getState().seedIntelligencePreview();
    expect(useStore.getState().intelligenceRequirements.length).toBeGreaterThan(0);
    expect(useStore.getState().intelligencePreviewActive).toBe(true);

    useStore.getState().hydratePersistenceCore(makeEmptySnapshotPayload());

    const state = useStore.getState();
    expect(state.indicators).toEqual([]);
    expect(state.intelligenceRequirements).toEqual([]);
    expect(state.threatGroups).toEqual([]);
    expect(state.sources).toEqual([]);
    expect(state.campaigns).toEqual([]);
    expect(state.intelligencePreviewActive).toBe(false);
    expect(state.workbenchPreviewActive).toBe(false);
  });

  it("keeps DB indicators when the snapshot has inventory", () => {
    useStore.getState().seedIntelligencePreview();
    const payload = makeEmptySnapshotPayload("tenant_with_iocs");
    payload.snapshot.indicators = [
      {
        id: "ind_live",
        value: "185.220.101.42",
        type: "ip",
        state: "published",
        activityClass: "scanning",
        sensitivity: "TLP:AMBER",
        createdAt: "2026-01-01T00:00:00.000Z",
        submittedBy: "u_test",
        threatGroupIds: [],
        campaignIds: [],
        tags: [],
        internalObservation: false,
        isMassScanner: false,
      },
    ];

    useStore.getState().hydratePersistenceCore(payload);

    const state = useStore.getState();
    expect(state.indicators).toHaveLength(1);
    expect(state.indicators[0]?.value).toBe("185.220.101.42");
    expect(state.intelligenceRequirements).toEqual([]);
    expect(state.intelligencePreviewActive).toBe(false);
  });
});
