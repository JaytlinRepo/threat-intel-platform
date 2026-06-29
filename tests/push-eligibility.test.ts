import { describe, expect, it } from "vitest";
import {
  integrationEligibleForIndicatorPush,
  integrationReadyForPush,
  meetsSeverityThreshold,
  meetsTlpCeiling,
  PUSH_CAPABLE_KINDS,
} from "@/lib/integrations/push-eligibility";
import { applyIntegrationPush } from "@/lib/connectors/apply-integration-push";
import type { Indicator, Integration } from "@/lib/types";

function baseIntegration(overrides: Partial<Integration> = {}): Integration {
  return {
    id: "int_def",
    kind: "defender_xdr",
    displayName: "Defender",
    status: "healthy",
    authConfigured: true,
    pushAction: "block",
    pushCount24h: 0,
    errorCount24h: 0,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function baseIndicator(overrides: Partial<Indicator> = {}): Indicator {
  return {
    id: "ind_1",
    type: "ip",
    value: "203.0.113.50",
    state: "published",
    sensitivity: "TLP:AMBER",
    submittedAt: "2026-01-01T00:00:00.000Z",
    submittedBy: "actor_1",
    ...overrides,
  };
}

describe("PUSH_CAPABLE_KINDS", () => {
  it("lists outbound D&R connectors", () => {
    expect(PUSH_CAPABLE_KINDS).toContain("defender_xdr");
    expect(PUSH_CAPABLE_KINDS).toContain("crowdstrike_falcon");
    expect(PUSH_CAPABLE_KINDS).toContain("splunk_es");
    expect(PUSH_CAPABLE_KINDS).toContain("panorama");
  });
});

describe("integrationReadyForPush", () => {
  it("requires auth, non-paused status, and a push action", () => {
    expect(integrationReadyForPush(baseIntegration())).toBe(true);
    expect(integrationReadyForPush(baseIntegration({ authConfigured: false }))).toBe(false);
    expect(integrationReadyForPush(baseIntegration({ status: "paused" }))).toBe(false);
    expect(integrationReadyForPush(baseIntegration({ pushAction: "none" }))).toBe(false);
    expect(integrationReadyForPush(baseIntegration({ kind: "splunk_es" }))).toBe(true);
    expect(integrationReadyForPush(baseIntegration({ kind: "microsoft_sentinel" }))).toBe(
      false
    );
  });
});

describe("integrationEligibleForIndicatorPush", () => {
  it("gates on published state, severity threshold, and TLP ceiling", () => {
    const integration = baseIntegration({
      pushSeverityThreshold: "high",
      pushTlpCeiling: "TLP:AMBER",
    });
    const indicator = baseIndicator();

    expect(integrationEligibleForIndicatorPush(integration, indicator, 600)).toBe(true);
    expect(
      integrationEligibleForIndicatorPush(integration, baseIndicator({ state: "draft" }), 600)
    ).toBe(false);
    expect(integrationEligibleForIndicatorPush(integration, indicator, 40)).toBe(false);
    expect(
      integrationEligibleForIndicatorPush(
        integration,
        baseIndicator({ sensitivity: "TLP:RED" }),
        600
      )
    ).toBe(false);
  });
});

describe("meetsSeverityThreshold", () => {
  it("compares verdict buckets", () => {
    expect(meetsSeverityThreshold(600, "high")).toBe(true);
    expect(meetsSeverityThreshold(50, "high")).toBe(false);
    expect(meetsSeverityThreshold(50)).toBe(true);
  });
});

describe("meetsTlpCeiling", () => {
  it("allows indicators at or below the ceiling", () => {
    expect(meetsTlpCeiling("TLP:GREEN", "TLP:AMBER")).toBe(true);
    expect(meetsTlpCeiling("TLP:RED", "TLP:AMBER")).toBe(false);
    expect(meetsTlpCeiling("TLP:AMBER")).toBe(true);
  });
});

describe("applyIntegrationPush", () => {
  it("bumps push counters and records a push sync event", () => {
    const integration = baseIntegration({ pushCount24h: 2, errorCount24h: 1 });
    const applied = applyIntegrationPush(
      { integration },
      {
        integrationId: integration.id,
        actorId: "actor_1",
        outcome: "success",
        durationMs: 120,
        accepted: true,
        indicatorValue: "203.0.113.50",
      }
    );

    expect(applied.syncEvent.direction).toBe("push");
    expect(applied.syncEvent.outcome).toBe("success");
    expect(applied.integration.pushCount24h).toBe(3);
    expect(applied.integration.errorCount24h).toBe(1);
    expect(applied.integration.status).toBe("healthy");
    expect(applied.auditEntry.action).toBe("integration.push");
  });

  it("marks degraded on failure", () => {
    const applied = applyIntegrationPush(
      { integration: baseIntegration() },
      {
        integrationId: "int_def",
        actorId: "actor_1",
        outcome: "failure",
        durationMs: 50,
        accepted: false,
        errorMessage: "auth failed",
      }
    );

    expect(applied.integration.status).toBe("degraded");
    expect(applied.integration.errorCount24h).toBe(1);
    expect(applied.syncEvent.outcome).toBe("failure");
  });
});
