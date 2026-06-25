import { describe, expect, it } from "vitest";
import { applyNormalizedClaims } from "@/lib/connectors/apply-normalized-claims";
import {
  claimContributesTenantScoring,
  evidenceContributesTenantScoring,
  isTenantEnvironmentSourceId,
  reconcileIndicatorTenantSignals,
} from "@/lib/connectors/ingest-scoring";
import { makeEvidence, makeIndicator, makeSource, NOW } from "./fixtures";

describe("ingest-scoring", () => {
  it("recognises detection & response source ids as tenant environment", () => {
    expect(isTenantEnvironmentSourceId("src_internal_siem")).toBe(true);
    expect(isTenantEnvironmentSourceId("src_internal_edr")).toBe(true);
    expect(isTenantEnvironmentSourceId("src_greynoise")).toBe(false);
    expect(
      isTenantEnvironmentSourceId("src_custom", {
        src_custom: makeSource({ id: "src_custom", category: "internal" }),
      })
    ).toBe(true);
  });

  it("treats vendor feed claims separately from tenant telemetry", () => {
    expect(
      claimContributesTenantScoring(
        { claimType: "reputation_assertion", signal: "supporting" },
        "src_misp"
      )
    ).toBe(false);
    expect(
      claimContributesTenantScoring(
        { claimType: "sigma_match", signal: "supporting" },
        "src_internal_edr"
      )
    ).toBe(true);
    expect(
      claimContributesTenantScoring(
        { claimType: "reputation_assertion", signal: "supporting" },
        "src_internal_edr"
      )
    ).toBe(true);
  });

  it("reconciles internalObservation from tenant evidence", () => {
    const indicator = makeIndicator({ internalObservation: false });
    const evidence = [
      makeEvidence({
        subjectId: indicator.id,
        claimType: "network_telemetry",
        sourceId: "src_internal_siem",
        signal: "supporting",
      }),
    ];
    const reconciled = reconcileIndicatorTenantSignals(indicator, evidence);
    expect(reconciled.internalObservation).toBe(true);
    expect(reconciled.internalObservationCount).toBe(1);
    expect(evidenceContributesTenantScoring(evidence[0]!)).toBe(true);
  });

  it("reconciles indicators after normalized claim ingest", () => {
    const integration = {
      id: "int_edr",
      kind: "defender_xdr" as const,
      category: "detection_response" as const,
      displayName: "Defender",
      vendor: "Microsoft",
      status: "healthy" as const,
      authConfigured: true,
      pushIntervalSeconds: 60,
      pullIntervalSeconds: 120,
      pushCount24h: 0,
      pullCount24h: 0,
      errorCount24h: 0,
      createdAt: NOW.toISOString(),
      updatedAt: NOW.toISOString(),
      createdBy: "u_test",
    };

    const applied = applyNormalizedClaims(
      {
        indicators: [],
        evidence: [],
        integration,
        sources: {
          src_internal_edr: makeSource({
            id: "src_internal_edr",
            category: "internal",
          }),
        },
      },
      {
        integrationId: integration.id,
        sourceId: "src_internal_edr",
        actorId: "u_test",
        claims: [
          {
            externalId: "defender:alert:1",
            indicatorType: "ip",
            indicatorValue: "198.51.100.77",
            claimType: "sigma_match",
            claimSummary: "Defender alert: suspicious outbound",
            sourceConfidence: 0.91,
            observedAt: NOW.toISOString(),
            assertedAt: NOW.toISOString(),
            signal: "supporting",
          },
        ],
        outcome: "success",
        durationMs: 8,
      }
    );

    expect(applied.indicatorsToCreate[0]?.internalObservation).toBe(true);
    expect(applied.evidenceToCreate[0]?.claimType).toBe("sigma_match");
  });
});
