import { describe, expect, it } from "vitest";
import {
  caseCreateData,
  evidenceCreateData,
  indicatorCreateData,
  integrationCreateData,
  integrationUpdateData,
  toCase,
  toEvidence,
  toIndicator,
  toIntegration,
} from "@/lib/persistence/mappers";
import type { Case, Evidence, Indicator, Integration } from "@/lib/types";

const sampleIndicator: Indicator = {
  id: "ind_map_test",
  type: "ip",
  value: "203.0.113.50",
  state: "provisional",
  createdAt: "2026-06-01T12:00:00.000Z",
  submittedBy: "u_priya",
  sensitivity: "TLP:AMBER",
  activityClass: "c2",
  tags: ["c2"],
  threatGroupIds: [],
  campaignIds: [],
  internalObservation: false,
  isMassScanner: false,
  mitreTechniques: ["T1071.001"],
};

const sampleEvidence: Evidence = {
  id: "ev_map_test",
  subjectId: "ind_map_test",
  subjectKind: "indicator",
  claimType: "human_analyst_assertion",
  claimValue: "Observed in SIEM",
  sourceId: "src_internal_siem",
  sourceConfidence: 0.9,
  observedAt: "2026-06-01T12:00:00.000Z",
  assertedAt: "2026-06-01T12:00:00.000Z",
  isTransitive: false,
  chainOfCustody: [{ at: "2026-06-01T12:00:00.000Z", by: "u_priya", action: "submitted" }],
  signal: "supporting",
};

describe("persistence mappers", () => {
  it("round-trips indicator fields including description", () => {
    const withDescription = { ...sampleIndicator, description: "C2 node observed in SIEM." };
    const create = indicatorCreateData("tenant_acme_prod", withDescription);
    const row = {
      ...create,
      updatedAt: new Date("2026-06-01T12:00:00.000Z"),
      mitreTechniques: create.mitreTechniques,
    };
    const back = toIndicator(row);
    expect(back.id).toBe(sampleIndicator.id);
    expect(back.description).toBe("C2 node observed in SIEM.");
    expect(back.mitreTechniques).toEqual(["T1071.001"]);
    expect(back.createdAt).toBe(sampleIndicator.createdAt);
  });

  it("round-trips evidence chain of custody", () => {
    const create = evidenceCreateData("tenant_acme_prod", sampleEvidence);
    const row = {
      ...create,
      createdAt: new Date("2026-06-01T12:00:00.000Z"),
      validUntil: null,
      supersedes: null,
      bridgingEntityId: null,
      rawArtifactRef: null,
    };
    const back = toEvidence(row as Parameters<typeof toEvidence>[0]);
    expect(back.chainOfCustody).toHaveLength(1);
    expect(back.claimType).toBe("human_analyst_assertion");
  });

  it("round-trips case payload fields", () => {
    const sampleCase: Case = {
      id: "case_map_test",
      title: "Test case",
      status: "open",
      severity: "elevated",
      assignedTo: "u_priya",
      createdAt: "2026-06-01T12:00:00.000Z",
      intelligenceRequirementIds: ["ir_1"],
      indicatorIds: ["ind_1"],
      summary: "Investigating",
      notes: [{ id: "n1", at: "2026-06-01T12:00:00.000Z", authorId: "u_priya", body: "Note", mentions: [] }],
    };
    const create = caseCreateData("tenant_acme_prod", sampleCase);
    const row = {
      ...create,
      updatedAt: new Date("2026-06-01T12:00:00.000Z"),
    };
    const back = toCase(row as Parameters<typeof toCase>[0]);
    expect(back.summary).toBe("Investigating");
    expect(back.notes).toHaveLength(1);
    expect(back.assignedTo).toBe("u_priya");
  });

  it("round-trips integration config fields", () => {
    const sampleIntegration: Integration = {
      id: "int_map_test",
      kind: "greynoise",
      category: "threat_intel",
      displayName: "GreyNoise",
      vendor: "GreyNoise",
      status: "healthy",
      authConfigured: true,
      pushCount24h: 0,
      pullCount24h: 42,
      errorCount24h: 1,
      lastPullAt: "2026-06-01T12:00:00.000Z",
      createdAt: "2026-06-01T10:00:00.000Z",
      updatedAt: "2026-06-01T12:00:00.000Z",
      createdBy: "u_kira",
    };
    const create = integrationCreateData("tenant_acme_prod", sampleIntegration);
    const row = {
      ...create,
      updatedAt: new Date("2026-06-01T12:00:00.000Z"),
    };
    const back = toIntegration(row as Parameters<typeof toIntegration>[0]);
    expect(back.pullCount24h).toBe(42);
    expect(back.vendor).toBe("GreyNoise");
    expect(back.lastPullAt).toBe("2026-06-01T12:00:00.000Z");

    const withSync = integrationUpdateData(sampleIntegration, {
      syncEvents: [
        {
          id: "iev_1",
          integrationId: "int_map_test",
          at: "2026-06-01T12:00:00.000Z",
          direction: "pull",
          outcome: "success",
          durationMs: 100,
        },
      ],
    });
    expect((withSync.config as { syncEvents: unknown[] }).syncEvents).toHaveLength(1);
  });
});
