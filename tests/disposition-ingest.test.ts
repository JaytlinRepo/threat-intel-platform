import { beforeEach, describe, expect, it } from "vitest";
import {
  dispositionFromWorkspaceObservation,
  dispositionIdForTelemetry,
  mergeTelemetryDisposition,
} from "@/lib/connectors/apply-disposition-from-observation";
import { makeIndicator } from "./fixtures";
import { useStore } from "@/lib/store";
import { createDemoTenantData } from "@/lib/tenant-bootstrap";
import { REF } from "@/lib/reference-iocs";
import type { Integration } from "@/lib/types";

function makeIntegration(over: Partial<Integration> = {}): Integration {
  return {
    id: "int_test",
    kind: "splunk_es",
    category: "detection_response",
    displayName: "Splunk ES",
    vendor: "Splunk",
    status: "healthy",
    authConfigured: true,
    pushCount24h: 0,
    pullCount24h: 0,
    errorCount24h: 0,
    ...over,
  };
}

describe("dispositionFromWorkspaceObservation", () => {
  it("builds a telemetry disposition from blocked observation", () => {
    const integration = makeIntegration({ id: "int_splunk", kind: "splunk_es" });
    const indicator = makeIndicator({ id: "ind_test", type: "ip", value: REF.apt29C2 });
    const disposition = dispositionFromWorkspaceObservation({
      integration,
      indicator,
      observation: {
        externalId: "splunk:ws:ip:1.2.3.4:day",
        workspaceId: "ws_local",
        indicatorType: "ip",
        indicatorValue: REF.apt29C2,
        observed: true,
        encounterCount: 7,
        dispositionOutcome: "blocked",
        lastObservedAt: "2026-06-16T12:00:00.000Z",
      },
    });

    expect(disposition).toMatchObject({
      id: dispositionIdForTelemetry("int_splunk", "ind_test"),
      indicatorId: "ind_test",
      controlId: "int_splunk",
      controlKind: "siem",
      outcome: "blocked",
      encounterCount: 7,
      blockCount: 7,
      analystConfirmed: false,
    });
  });

  it("maps native bypass cause through integration mapping", () => {
    const integration = makeIntegration({
      id: "int_splunk",
      kind: "splunk_es",
      bypassCauseMapping: { policy_override: "policy_override" },
    });
    const indicator = makeIndicator({ id: "ind_test", type: "domain", value: "evil.example" });
    const disposition = dispositionFromWorkspaceObservation({
      integration,
      indicator,
      observation: {
        externalId: "splunk:ws:domain:evil.example:day",
        workspaceId: "ws_local",
        indicatorType: "domain",
        indicatorValue: "evil.example",
        observed: true,
        encounterCount: 2,
        dispositionOutcome: "bypassed",
        nativeBypassCause: "policy_override",
        lastObservedAt: "2026-06-16T12:00:00.000Z",
      },
    });

    expect(disposition?.outcome).toBe("bypassed");
    expect(disposition?.bypassCause).toBe("policy_override");
    expect(disposition?.blockCount).toBe(0);
  });

  it("returns null when observation has no disposition outcome", () => {
    const disposition = dispositionFromWorkspaceObservation({
      integration: makeIntegration({ kind: "splunk_es" }),
      indicator: makeIndicator(),
      observation: {
        externalId: "x",
        workspaceId: "ws",
        indicatorType: "ip",
        indicatorValue: "1.1.1.1",
        observed: true,
        encounterCount: 1,
      },
    });
    expect(disposition).toBeNull();
  });
});

describe("mergeTelemetryDisposition", () => {
  it("preserves analyst-confirmed rows while updating counts", () => {
    const existing = {
      id: "disp_1",
      indicatorId: "ind_1",
      controlId: "int_1",
      controlKind: "siem" as const,
      deployedAt: "2026-06-01T00:00:00.000Z",
      outcome: "blocked" as const,
      analystConfirmed: true,
      encounterCount: 3,
      blockCount: 3,
      lastEncounterAt: "2026-06-10T00:00:00.000Z",
    };
    const incoming = {
      ...existing,
      encounterCount: 9,
      blockCount: 8,
      lastEncounterAt: "2026-06-16T00:00:00.000Z",
    };
    const merged = mergeTelemetryDisposition(existing, incoming);
    expect(merged.analystConfirmed).toBe(true);
    expect(merged.encounterCount).toBe(9);
    expect(merged.blockCount).toBe(8);
    expect(merged.outcome).toBe("blocked");
  });
});

describe("ingestWorkspaceObservations — disposition rows", () => {
  beforeEach(() => {
    useStore.setState(createDemoTenantData());
  });

  it("creates telemetry disposition and disposition.received event", () => {
    const indicator = useStore
      .getState()
      .indicators.find((i) => i.type === "ip" && i.value === REF.apt29C2);
    expect(indicator).toBeDefined();

    const before = useStore.getState().dispositions.length;
    useStore.getState().ingestWorkspaceObservations({
      integrationId: "int_splunk",
      observations: [
        {
          externalId: `splunk:ws_local:ip:${REF.apt29C2}:2026-06-16`,
          workspaceId: "ws_local",
          indicatorType: "ip",
          indicatorValue: REF.apt29C2,
          observed: true,
          encounterCount: 5,
          dispositionOutcome: "blocked",
          lastObservedAt: new Date().toISOString(),
        },
      ],
      outcome: "success",
      durationMs: 5,
    });

    const dispositions = useStore.getState().dispositions;
    expect(dispositions.length).toBeGreaterThan(before);
    const row = dispositions.find(
      (d) => d.indicatorId === indicator!.id && d.controlId === "int_splunk"
    );
    expect(row?.outcome).toBe("blocked");
    expect(row?.encounterCount).toBeGreaterThanOrEqual(5);

    const event = useStore
      .getState()
      .events.find(
        (e) =>
          e.kind === "disposition.received" &&
          e.scope.kind === "indicator" &&
          e.scope.id === indicator!.id
      );
    expect(event).toBeDefined();
  });
});
