import { describe, expect, it } from "vitest";
import {
  applyWorkspaceObservationScoring,
  buildTelemetryClaimSummary,
  externalEvidenceId,
  localTenantWorkspaceIds,
  telemetryEvidenceExternalId,
  workspaceObservationAffectsTenantScoring,
  workspaceObservationQualifiesForScoring,
} from "@/lib/connectors/apply-workspace-observation-scoring";
import { computeIndicatorVerdict } from "@/lib/indicator-verdict";
import { hasTenantThreatSignal } from "@/lib/scoring-signals";
import { REF } from "@/lib/reference-iocs";
import { makeIndicator, makeSource, NOW } from "./fixtures";
import type { Integration } from "@/lib/types";

const TENANT_WORKSPACE = "9f2c7b34-1e8a-4f0d-b9c1-3e1a8f2c7b34";

const splunkIntegration: Integration = {
  id: "int_splunk",
  kind: "splunk_es",
  category: "detection_response",
  displayName: "Splunk Enterprise Security",
  vendor: "Splunk",
  status: "healthy",
  authConfigured: true,
  pushIntervalSeconds: 60,
  pullIntervalSeconds: 120,
  pushCount24h: 0,
  pullCount24h: 0,
  errorCount24h: 0,
  workspaceId: TENANT_WORKSPACE,
  createdAt: NOW.toISOString(),
  updatedAt: NOW.toISOString(),
  createdBy: "u_test",
};

describe("workspace observation scoring helpers", () => {
  it("qualifies encounters with positive counts", () => {
    expect(
      workspaceObservationQualifiesForScoring({
        observed: true,
        encounterCount: 3,
        dispositionOutcome: "blocked",
      })
    ).toBe(true);
    expect(
      workspaceObservationQualifiesForScoring({
        observed: false,
        encounterCount: 0,
        dispositionOutcome: "no_encounter",
      })
    ).toBe(false);
  });

  it("scopes partner hub observations away from tenant scoring", () => {
    expect(
      workspaceObservationAffectsTenantScoring(
        { workspaceId: "ws_partner_alpha" },
        { tenantWorkspaceIds: [TENANT_WORKSPACE], consortiumHubEnabled: true }
      )
    ).toBe(false);
    expect(
      workspaceObservationAffectsTenantScoring(
        { workspaceId: TENANT_WORKSPACE },
        { tenantWorkspaceIds: [TENANT_WORKSPACE], consortiumHubEnabled: true }
      )
    ).toBe(true);
  });

  it("collects local tenant workspace ids from users", () => {
    expect(
      localTenantWorkspaceIds([
        { workspaceId: TENANT_WORKSPACE },
        { workspaceId: TENANT_WORKSPACE },
        {},
      ])
    ).toEqual([TENANT_WORKSPACE]);
  });
});

describe("applyWorkspaceObservationScoring", () => {
  it("creates network_telemetry evidence and flags internal observation for local Splunk hits", () => {
    const indicator = makeIndicator({
      id: "ind_splunk_hit",
      type: "ip",
      value: REF.apt29C2,
      internalObservation: false,
      isMassScanner: true,
    });
    const sources = {
      src_internal_siem: makeSource({
        id: "src_internal_siem",
        category: "internal",
        reliability: 0.95,
      }),
    };

    const observation = {
      externalId: `splunk:${TENANT_WORKSPACE}:ip:${REF.apt29C2}:2026-06-16`,
      workspaceId: TENANT_WORKSPACE,
      indicatorType: "ip" as const,
      indicatorValue: REF.apt29C2,
      observed: true,
      encounterCount: 14,
      lastObservedAt: NOW.toISOString(),
      dispositionOutcome: "blocked" as const,
    };

    const applied = applyWorkspaceObservationScoring({
      integration: splunkIntegration,
      actorId: "u_analyst",
      observations: [observation],
      indicators: [indicator],
      evidence: [],
      tenantWorkspaceIds: [TENANT_WORKSPACE],
      consortiumHubEnabled: true,
      now: NOW.toISOString(),
    });

    expect(applied.telemetryEvidenceCreated).toBe(1);
    expect(applied.indicatorsToUpdate[0]?.internalObservation).toBe(true);
    expect(applied.indicatorsToUpdate[0]?.internalObservationCount).toBe(14);

    const ev = applied.evidenceToCreate[0]!;
    expect(ev.claimType).toBe("network_telemetry");
    expect(ev.sourceId).toBe("src_internal_siem");
    expect(ev.signal).toBe("supporting");
    expect(buildTelemetryClaimSummary(observation, splunkIntegration.displayName)).toContain(
      "14 encounters"
    );

    const extId = telemetryEvidenceExternalId({
      integrationId: splunkIntegration.id,
      workspaceId: TENANT_WORKSPACE,
      indicatorType: "ip",
      indicatorValue: REF.apt29C2,
    });
    expect(ev.id).toBe(externalEvidenceId(extId));

    const mergedIndicator = applied.indicatorsToUpdate[0]!;
    const verdict = computeIndicatorVerdict(
      mergedIndicator,
      applied.evidenceToCreate,
      sources,
      null,
      NOW
    );
    // Tenant telemetry builds the score in full scope; mass-scanner ceiling is
    // lifted when the environment has observed the IOC.
    expect(hasTenantThreatSignal(mergedIndicator, applied.evidenceToCreate)).toBe(true);
    expect(verdict.score).toBeGreaterThan(350);
    expect(verdict.assembly.massScannerCeiling).toBeNull();
  });

  it("appends a superseding revision instead of mutating prior telemetry evidence", () => {
    const indicator = makeIndicator({
      id: "ind_splunk_hit",
      type: "ip",
      value: REF.apt29C2,
    });
    const observation = {
      externalId: `splunk:${TENANT_WORKSPACE}:ip:${REF.apt29C2}:2026-06-16`,
      workspaceId: TENANT_WORKSPACE,
      indicatorType: "ip" as const,
      indicatorValue: REF.apt29C2,
      observed: true,
      encounterCount: 3,
      lastObservedAt: NOW.toISOString(),
      dispositionOutcome: "blocked" as const,
    };

    const first = applyWorkspaceObservationScoring({
      integration: splunkIntegration,
      actorId: "u_analyst",
      observations: [observation],
      indicators: [indicator],
      evidence: [],
      tenantWorkspaceIds: [TENANT_WORKSPACE],
      consortiumHubEnabled: true,
      now: NOW.toISOString(),
    });
    expect(first.telemetryEvidenceCreated).toBe(1);
    expect(first.telemetryEvidenceUpdated).toBe(0);
    const root = first.evidenceToCreate[0]!;

    const later = new Date(NOW.getTime() + 60_000).toISOString();
    const second = applyWorkspaceObservationScoring({
      integration: splunkIntegration,
      actorId: "u_analyst",
      observations: [{ ...observation, encounterCount: 9 }],
      indicators: [indicator],
      evidence: [root],
      tenantWorkspaceIds: [TENANT_WORKSPACE],
      consortiumHubEnabled: true,
      now: later,
    });

    expect(second.telemetryEvidenceCreated).toBe(0);
    expect(second.telemetryEvidenceUpdated).toBe(1);
    expect(second.evidenceToCreate).toHaveLength(1);
    expect(second.evidenceToCreate[0]?.supersedes).toBe(root.id);
    expect(second.evidenceToCreate[0]?.id).not.toBe(root.id);
    expect(root.claimValue).toContain("3 encounters");
  });

  it("skips consortium partner workspace observations for scoring", () => {
    const indicator = makeIndicator({
      type: "ip",
      value: REF.apt29C2,
      internalObservation: false,
    });

    const applied = applyWorkspaceObservationScoring({
      integration: splunkIntegration,
      actorId: "u_analyst",
      observations: [
        {
          externalId: "splunk:ws_partner_alpha:ip:x:day",
          workspaceId: "ws_partner_alpha",
          indicatorType: "ip",
          indicatorValue: REF.apt29C2,
          observed: true,
          encounterCount: 9,
          dispositionOutcome: "blocked",
        },
      ],
      indicators: [indicator],
      evidence: [],
      tenantWorkspaceIds: [TENANT_WORKSPACE],
      consortiumHubEnabled: true,
    });

    expect(applied.telemetryEvidenceCreated).toBe(0);
    expect(applied.indicatorsToUpdate).toHaveLength(0);
  });
});
