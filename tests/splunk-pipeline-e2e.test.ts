// End-to-end proof that the detect-and-alert pipeline works on a SIMULATED
// Splunk feed — no live Splunk tenant required. This is the harness the product
// walkthrough refers to: hand-authored (or captured) Splunk search rows are run
// through the exact production path and we assert the alerts that fall out.
//
//   Splunk export JSON  (mocked fetch — the ONLY simulated part)
//     → splunkEsAdapter.pull        (real: fetch → normalizeSplunkRow)
//     → ingestWorkspaceObservations (real: store action — scoring bridge)
//         → network_telemetry evidence + internalObservation on the indicator
//     → rank indicators             (real: computeVerdict → computeRelevance,
//                                     mirrors useLiveDashboardQueue exactly)
//     → deriveActNowAlerts          (real: the act-now inbox engine)
//
// Run it as a live demo:  npx vitest run tests/splunk-pipeline-e2e.test.ts
// The console output narrates each Splunk row → observation → indicator → alert.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useStore } from "@/lib/store";
import { createDemoTenantData } from "@/lib/tenant-bootstrap";
import { REF } from "@/lib/reference-iocs";
import { SPLUNK_SCENARIOS, SPLUNK_DAILY_PULL } from "@/lib/connectors/fixtures/splunk-es-scenarios";
import {
  SPLUNK_INTEGRATION_ID,
  localWorkspaceId,
  feedSplunk,
  rankAndAlert,
  indicatorByValue,
  alertFor,
} from "./support/splunk-pipeline";

beforeEach(() => {
  useStore.setState(createDemoTenantData());
  useStore.getState().assignIntegrationWorkspace(SPLUNK_INTEGRATION_ID, localWorkspaceId());
  vi.stubGlobal("fetch", vi.fn());
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Splunk simulated feed → detect-and-alert pipeline", () => {
  it("blocked high-volume C2 → internal observation → act-now alert", async () => {
    const sc = SPLUNK_SCENARIOS.blockedHighVolume;
    const { ingest } = await feedSplunk(sc.rows);
    const { alerts } = rankAndAlert();

    const ind = indicatorByValue(REF.apt29C2);
    const alert = alertFor(alerts, REF.apt29C2);

    expect(ingest.telemetryEvidenceCreated).toBeGreaterThan(0);
    expect(ind?.internalObservation).toBe(true);
    expect(ind?.internalObservationCount).toBeGreaterThanOrEqual(14);
    expect(alert).toBeDefined();
    expect(["block", "investigate"]).toContain(alert!.recommendedActionKind);

    console.log(
      `\n[1] BLOCKED ×14  ${sc.label}\n` +
        `    → observation(blocked) → internalObservation=true (count ${ind?.internalObservationCount})\n` +
        `    → ALERT  ${alert!.severity.toUpperCase()} · ${alert!.kind} · ${alert!.recommendedAction}`
    );
  });

  it("bypassed control gap → highest-confidence internal signal → act-now alert", async () => {
    const sc = SPLUNK_SCENARIOS.bypassedControlGap;
    const { observations } = await feedSplunk(sc.rows);
    const { alerts } = rankAndAlert();

    const obs = observations[0];
    const ind = indicatorByValue(REF.fin7SmishGateway);
    const alert = alertFor(alerts, REF.fin7SmishGateway);

    expect(obs?.dispositionOutcome).toBe("bypassed");
    expect(obs?.nativeBypassCause).toBe("proxy_policy_override");
    expect(ind?.internalObservation).toBe(true);
    expect(ind?.internalBypassed).toBe(true);
    expect(alert).toBeDefined();
    // A bypass escalates harder than a blocked sighting: critical + contain.
    expect(alert!.severity).toBe("critical");
    expect(alert!.kind).toBe("escalate");
    expect(alert!.internalBypassed).toBe(true);
    expect(alert!.recommendedActionKind).toBe("block");
    expect(alert!.recommendedAction).toMatch(/[Cc]ontain/);

    console.log(
      `\n[2] BYPASSED  ${sc.label}\n` +
        `    → observation(bypassed, cause=${obs?.nativeBypassCause}) → internalBypassed=true\n` +
        `    → ALERT  ${alert!.severity.toUpperCase()} · ${alert!.kind} · ${alert!.recommendedAction}`
    );
  });

  it("false-positive disposition is suppressed — no evidence, no alert", async () => {
    const sc = SPLUNK_SCENARIOS.falsePositiveSuppressed;
    const { ingest } = await feedSplunk(sc.rows);
    const { alerts } = rankAndAlert();

    // The observation row is still recorded, but it must not score or alert.
    expect(ingest.telemetryEvidenceCreated).toBe(0);
    expect(alertFor(alerts, REF.falsePositiveDns)).toBeUndefined();

    console.log(
      `\n[3] FALSE POSITIVE  ${sc.label}\n` +
        `    → observation(false_positive) → does NOT qualify for scoring\n` +
        `    → telemetry evidence created: ${ingest.telemetryEvidenceCreated} · act-now alert: none  ✔ suppressed`
    );
  });

  it("net-new: heavy internal blocks on an under-rated IOC → act-now alert", async () => {
    const sc = SPLUNK_SCENARIOS.netNewUnderrated;
    await feedSplunk(sc.rows);
    const { alerts } = rankAndAlert();

    const ind = indicatorByValue(REF.voltStaging);
    const alert = alertFor(alerts, REF.voltStaging);

    expect(ind?.internalObservation).toBe(true);
    expect(ind?.internalObservationCount).toBeGreaterThanOrEqual(40);
    expect(alert).toBeDefined();

    console.log(
      `\n[4] NET-NEW  ${sc.label}\n` +
        `    → observation(blocked ×40) → internalObservation=true\n` +
        `    → ALERT  ${alert!.severity.toUpperCase()} · ${alert!.kind} · ${alert!.recommendedAction}`
    );
  });

  it("malware hash from a raw file_hash column normalizes + alerts", async () => {
    const sc = SPLUNK_SCENARIOS.malwareHashBlocked;
    const { observations } = await feedSplunk(sc.rows);
    const { alerts } = rankAndAlert();

    expect(observations[0]?.indicatorType).toBe("hash_sha256");
    const alert = alertFor(alerts, REF.eicarSha256);
    expect(alert).toBeDefined();

    console.log(
      `\n[5] HASH (type inferred)  ${sc.label}\n` +
        `    → observation(hash_sha256) → ALERT ${alert!.severity.toUpperCase()} · ${alert!.recommendedAction}`
    );
  });

  it("high-volume mass scanner does NOT manufacture an act-now alert", async () => {
    const sc = SPLUNK_SCENARIOS.scannerNoise;
    await feedSplunk(sc.rows);
    const { alerts } = rankAndAlert();

    expect(alertFor(alerts, REF.censysScanner)).toBeUndefined();

    console.log(
      `\n[6] SCANNER NOISE  ${sc.label}\n` +
        `    → blocked ×120 but background-noise → not act-now  ✔ volume ≠ urgency`
    );
  });

  it("auto-creates a provisional indicator when a bypass hits an UNtracked IOC", async () => {
    const untracked = "203.0.113.66"; // TEST-NET-3, not in seeded inventory
    expect(indicatorByValue(untracked)).toBeUndefined();

    const { ingest } = await feedSplunk([
      {
        indicator: untracked,
        indicator_type: "ip",
        count: "5",
        _time: new Date().toISOString(),
        action: "bypassed",
        failure_reason: "waf_rule_disabled",
      },
    ]);
    const { alerts } = rankAndAlert();

    expect(ingest.indicatorsAutoCreated).toBe(1);
    const created = indicatorByValue(untracked);
    expect(created?.state).toBe("provisional");
    expect(created?.internalObservation).toBe(true);
    expect(created?.internalBypassed).toBe(true);
    expect(created?.tags).toContain("control-bypass");

    const alert = alertFor(alerts, untracked);
    expect(alert).toBeDefined();
    expect(alert!.severity).toBe("critical");
    expect(alert!.recommendedActionKind).toBe("block");

    console.log(
      `\n[AUTO-CREATE]  untracked ${untracked} BYPASSED (waf_rule_disabled)\n` +
        `    → no indicator existed → provisional indicator auto-created (internalBypassed=true)\n` +
        `    → ALERT  ${alert!.severity.toUpperCase()} · ${alert!.kind} · ${alert!.recommendedAction}`
    );
  });

  it("a full daily pull produces a coherent, de-noised alert set", async () => {
    const { ingest } = await feedSplunk(SPLUNK_DAILY_PULL);
    const { aboveFloor, alerts } = rankAndAlert();

    // Meaningful threats surface…
    expect(alertFor(alerts, REF.apt29C2)).toBeDefined();
    expect(alertFor(alerts, REF.fin7SmishGateway)).toBeDefined();
    expect(alertFor(alerts, REF.voltStaging)).toBeDefined();
    // …noise does not.
    expect(alertFor(alerts, REF.falsePositiveDns)).toBeUndefined();
    expect(alertFor(alerts, REF.censysScanner)).toBeUndefined();
    // Every act-now alert recommends a decision, never "monitor".
    for (const a of alerts) expect(["block", "investigate"]).toContain(a.recommendedActionKind);

    console.log(
      `\n[7] DAILY PULL — ${SPLUNK_DAILY_PULL.length} Splunk rows, ${ingest.telemetryEvidenceCreated} scored\n` +
        `    Above floor: ${aboveFloor.length} indicators\n` +
        alerts
          .map(
            (a) =>
              `    • ${a.severity.toUpperCase().padEnd(8)} ${a.kind.padEnd(9)} ${a.recommendedActionKind.padEnd(11)} ${a.indicatorValue}`
          )
          .join("\n")
    );
    expect(alerts.length).toBeGreaterThan(0);
  });
});
