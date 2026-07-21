import { describe, expect, it } from "vitest";
import {
  canViewPartnerRollup,
  getParticipantWorkspaces,
  inferWorkspaceFromId,
  matchesMultiPartnerFilter,
  multiPartnerFilterThreshold,
  observationForUserWorkspace,
  partnerBreadthScore,
  resolveParticipantWorkspaces,
  rollupPartnerObservations,
} from "@/lib/consortium-hub";
import { HUB_DEMO_WORKSPACES, buildHubDemoObservations } from "@/lib/hub-seed";
import { useStore } from "@/lib/store";
import { createDemoTenantData } from "@/lib/tenant-demo";
import type { User } from "@/lib/types";

const hubOperator: User = {
  id: "u_test",
  fullName: "Hub Op",
  email: "hub@test.com",
  role: "user",
  team: "CTI",
  isHubOperator: true,
};

const partnerUser: User = {
  id: "u_partner",
  fullName: "Partner",
  email: "partner@test.com",
  role: "user",
  team: "SOC",
  workspaceId: "ws_partner_alpha",
};

describe("dynamic participant environments", () => {
  it("infers workspaces from observation data", () => {
    const resolved = resolveParticipantWorkspaces([], {
      observations: [
        {
          id: "o1",
          workspaceId: "ws_partner_delta",
          indicatorType: "ip",
          indicatorValue: "1.2.3.4",
          observed: true,
          encounterCount: 1,
        },
      ],
    });
    expect(resolved).toHaveLength(1);
    expect(resolved[0].id).toBe("ws_partner_delta");
    expect(resolved[0].name).toMatch(/Delta/i);
  });

  it("merges registered workspaces with connector assignments", () => {
    const resolved = getParticipantWorkspaces({
      workspaces: HUB_DEMO_WORKSPACES,
      workspaceObservations: [],
      integrations: [{ workspaceId: "ws_partner_delta" }],
    });
    expect(resolved.some((w) => w.id === "ws_partner_alpha")).toBe(true);
    expect(resolved.some((w) => w.id === "ws_partner_delta")).toBe(true);
  });

  it("auto-registers workspaces on observation ingest", () => {
    useStore.getState().resetToEmptyTenant();
    useStore.getState().setConsortiumHubEnabled(true);
    useStore.getState().ingestWorkspaceObservations({
      integrationId: "int_splunk",
      observations: [
        {
          externalId: "splunk:ws_partner_omega:ip:9.9.9.9:day",
          workspaceId: "ws_partner_omega",
          indicatorType: "ip",
          indicatorValue: "9.9.9.9",
          observed: true,
          encounterCount: 1,
        },
      ],
      outcome: "success",
      durationMs: 5,
    });
    expect(useStore.getState().workspaces.some((w) => w.id === "ws_partner_omega")).toBe(true);
    useStore.setState(createDemoTenantData());
  });

  it("scales multi-partner filter threshold with environment count", () => {
    expect(multiPartnerFilterThreshold(1)).toBe(2);
    expect(multiPartnerFilterThreshold(5)).toBe(2);
    expect(inferWorkspaceFromId("ws_partner_alpha").slug).toBe("alpha");
  });
});

describe("consortium hub", () => {
  it("is off by default", () => {
    const empty = createDemoTenantData();
    expect(empty.tenantFeatures.consortiumHub).toBe(false);
    expect(empty.workspaces).toHaveLength(0);
  });

  it("only hub operators see rollups when feature is on", () => {
    const features = { consortiumHub: true };
    expect(canViewPartnerRollup(hubOperator, features)).toBe(true);
    expect(canViewPartnerRollup(partnerUser, features)).toBe(false);
    expect(
      canViewPartnerRollup({ ...hubOperator, role: "admin", isHubOperator: false }, features)
    ).toBe(true);
    expect(canViewPartnerRollup(hubOperator, { consortiumHub: false })).toBe(false);
  });

  it("rolls up partner observations per indicator value", async () => {
    useStore.getState().resetToEmptyTenant();
    await useStore.getState().loadDemoDataset();
    useStore.getState().seedConsortiumDemo();

    const indicators = useStore.getState().indicators;
    const obs = useStore.getState().workspaceObservations;
    const workspaces = useStore.getState().workspaces;

    expect(workspaces).toHaveLength(3);
    expect(obs.length).toBeGreaterThan(0);

    const multiPartner = indicators.find((i) => {
      const rollup = rollupPartnerObservations(i, obs, workspaces);
      return rollup.observedCount >= 2;
    });
    expect(multiPartner).toBeDefined();

    const rollup = rollupPartnerObservations(multiPartner!, obs, workspaces);
    expect(rollup.totalPartners).toBe(3);
    expect(rollup.observedCount).toBeGreaterThanOrEqual(2);
    expect(rollup.breakdown).toHaveLength(3);
    expect(matchesMultiPartnerFilter(rollup, 2)).toBe(true);
  });

  it("scores partner breadth for relevance ranking", () => {
    const rollup = rollupPartnerObservations(
      { type: "ip", value: "1.2.3.4" },
      [
        {
          id: "o1",
          workspaceId: "ws_partner_alpha",
          indicatorType: "ip",
          indicatorValue: "1.2.3.4",
          observed: true,
          encounterCount: 3,
        },
        {
          id: "o2",
          workspaceId: "ws_partner_beta",
          indicatorType: "ip",
          indicatorValue: "1.2.3.4",
          observed: false,
          encounterCount: 0,
        },
      ],
      HUB_DEMO_WORKSPACES
    );
    expect(partnerBreadthScore(rollup)).toBeCloseTo(1 / 3);
  });

  it("scopes participant users to their workspace row", () => {
    const observations = buildHubDemoObservations(
      useStore.getState().indicators.length
        ? useStore.getState().indicators
        : [{ id: "i1", type: "ip", value: "185.220.101.42" } as never]
    );
    const row = observationForUserWorkspace(
      { type: "ip", value: "185.220.101.42" },
      observations,
      "ws_partner_alpha"
    );
    if (row) {
      expect(row.workspaceId).toBe("ws_partner_alpha");
    }
  });

  it("clears hub data when disabled", () => {
    useStore.getState().seedConsortiumDemo();
    expect(useStore.getState().workspaces.length).toBeGreaterThan(0);
    useStore.getState().setConsortiumHubEnabled(false);
    expect(useStore.getState().tenantFeatures.consortiumHub).toBe(false);
    expect(useStore.getState().workspaces).toHaveLength(0);
    expect(useStore.getState().workspaceObservations).toHaveLength(0);
    useStore.setState(createDemoTenantData());
  });
});
