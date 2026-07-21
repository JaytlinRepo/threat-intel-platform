// Interchangeability proof: a tenant on CrowdStrike (NO Splunk) gets the exact
// same detect-and-alert behavior, because Falcon detections normalize into the
// same observation shape and run the identical downstream pipeline.
//
//   npx vitest run tests/crowdstrike-pipeline.test.ts

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useStore } from "@/lib/store";
import { createDemoTenantData } from "@/lib/tenant-bootstrap";
import { REF } from "@/lib/reference-iocs";
import { crowdstrikeFalconAdapter } from "@/lib/connectors/crowdstrike-falcon";
import type { FalconDetection } from "@/lib/connectors/crowdstrike-detections";
import {
  CROWDSTRIKE_INTEGRATION_ID,
  localWorkspaceId,
  feedCrowdStrike,
  rankAndAlert,
  indicatorByValue,
  alertFor,
} from "./support/splunk-pipeline";

beforeEach(() => {
  useStore.setState(createDemoTenantData());
  useStore.getState().assignIntegrationWorkspace(CROWDSTRIKE_INTEGRATION_ID, localWorkspaceId());
  vi.stubGlobal("fetch", vi.fn());
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const UNTRACKED = "203.0.113.71";

describe("CrowdStrike Falcon detections → detect-and-alert pipeline", () => {
  it("prevented + policy_disabled detections normalize to blocked + bypassed", async () => {
    const detections: FalconDetection[] = [
      {
        detection_id: "ldt:1",
        device: { hostname: "WIN-EXEC-04" },
        behaviors: [
          {
            ioc_type: "ipv4",
            ioc_value: REF.apt29C2,
            timestamp: new Date().toISOString(),
            pattern_disposition_details: { detect: true, prevent: true },
          },
        ],
      },
      {
        detection_id: "ldt:2",
        device: { hostname: "WIN-FIN-2291" },
        behaviors: [
          {
            ioc_type: "ipv4",
            ioc_value: REF.fin7SmishGateway,
            timestamp: new Date().toISOString(),
            pattern_disposition_details: { detect: true, policy_disabled: true },
          },
        ],
      },
    ];

    const { observations } = feedCrowdStrike(detections);
    const { alerts } = rankAndAlert();

    const byValue = new Map(observations.map((o) => [o.indicatorValue, o]));
    expect(byValue.get(REF.apt29C2)?.dispositionOutcome).toBe("blocked");
    expect(byValue.get(REF.fin7SmishGateway)?.dispositionOutcome).toBe("bypassed");
    expect(byValue.get(REF.fin7SmishGateway)?.nativeBypassCause).toBe("policy_disabled");

    // Same alert outcomes as the Splunk feed produced.
    expect(alertFor(alerts, REF.apt29C2)).toBeDefined();
    const fin7 = alertFor(alerts, REF.fin7SmishGateway)!;
    expect(indicatorByValue(REF.fin7SmishGateway)?.internalBypassed).toBe(true);
    expect(fin7.severity).toBe("critical");
    expect(fin7.kind).toBe("escalate");
    expect(fin7.recommendedActionKind).toBe("block");
    expect(fin7.recommendedAction).toMatch(/[Cc]ontain/);

    console.log(
      `\nCROWDSTRIKE FEED (no Splunk) — ${observations.length} detections\n` +
        alerts
          .map(
            (a) =>
              `  • ${a.severity.toUpperCase().padEnd(8)} ${a.kind.padEnd(9)} ${a.recommendedActionKind.padEnd(11)} ${a.indicatorValue}` +
              (a.internalBypassed ? "   ⚠ control bypass" : "")
          )
          .join("\n")
    );
  });

  it("auto-creates a provisional indicator from an untracked Falcon bypass", () => {
    expect(indicatorByValue(UNTRACKED)).toBeUndefined();
    const { ingest } = feedCrowdStrike([
      {
        detection_id: "ldt:3",
        device: { hostname: "WIN-HR-88" },
        behaviors: [
          {
            ioc_type: "ipv4",
            ioc_value: UNTRACKED,
            timestamp: new Date().toISOString(),
            // blocking unsupported on this platform → control gap
            pattern_disposition_details: { detect: true, blocking_unsupported: true },
          },
        ],
      },
    ]);
    const { alerts } = rankAndAlert();

    expect(ingest.indicatorsAutoCreated).toBe(1);
    const created = indicatorByValue(UNTRACKED);
    expect(created?.state).toBe("provisional");
    expect(created?.internalBypassed).toBe(true);
    const disposition = useStore
      .getState()
      .dispositions.find((d) => d.indicatorId === created?.id && d.outcome === "bypassed");
    expect(disposition?.bypassCause).toBe("coverage_gap");
    const alert = alertFor(alerts, UNTRACKED)!;
    expect(alert).toBeDefined();
    expect(alert.severity).toBe("critical");
    expect(alert.recommendedActionKind).toBe("block");
  });

  it("the adapter itself emits detections as observations (fixture mode)", async () => {
    const res = await crowdstrikeFalconAdapter.pull({
      tenantId: "demo",
      workspaceId: localWorkspaceId(),
      config: {},
      inventoryIndicators: [],
    });
    expect(crowdstrikeFalconAdapter.descriptor.pullOutput).toBe("both");
    expect(res.workspaceObservations?.length).toBeGreaterThan(0);
    const fin7 = res.workspaceObservations?.find((o) => o.indicatorValue === REF.fin7SmishGateway);
    expect(fin7?.dispositionOutcome).toBe("bypassed");
  });
});
