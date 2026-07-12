// Hands the pipeline a REAL-SHAPED captured Splunk export — the messy JSON a
// tenant's `search index=notable … | stats …` job actually returns, with CIM
// noise fields (src/dest/signature/dvc/_raw/sourcetype), ISO _time, a
// disposition-field false positive, an untracked sighting, and a malformed row.
// Proves the normalizer picks the right observable + disposition out of the
// noise and the pipeline reacts correctly — end to end.
//
//   npx vitest run tests/splunk-real-export.test.ts

import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useStore } from "@/lib/store";
import { createDemoTenantData } from "@/lib/tenant-bootstrap";
import { REF } from "@/lib/reference-iocs";
import {
  SPLUNK_INTEGRATION_ID,
  localWorkspaceId,
  feedSplunk,
  rankAndAlert,
  indicatorByValue,
  alertFor,
} from "./support/splunk-pipeline";

const EXPORT_PATH = "lib/connectors/fixtures/splunk-export-sample.json";
const UNTRACKED_IP = "198.51.100.23";

beforeEach(() => {
  useStore.setState(createDemoTenantData());
  useStore.getState().assignIntegrationWorkspace(SPLUNK_INTEGRATION_ID, localWorkspaceId());
  vi.stubGlobal("fetch", vi.fn());
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("captured Splunk export → pipeline", () => {
  it("extracts observables from noisy real-world rows and reacts correctly", async () => {
    const rawExport = readFileSync(EXPORT_PATH, "utf8");
    const { observations, ingest } = await feedSplunk(rawExport);
    const { aboveFloor, alerts } = rankAndAlert();

    // ── Normalization: 6 observables extracted, 1 malformed row dropped ──────
    const byValue = new Map(observations.map((o) => [o.indicatorValue, o]));
    expect(observations).toHaveLength(6);
    expect(byValue.get(REF.eicarSha256)?.indicatorType).toBe("hash_sha256"); // inferred from sha256 col
    expect(byValue.get(REF.apt29C2)?.dispositionOutcome).toBe("blocked");
    expect(byValue.get(REF.fin7SmishGateway)?.dispositionOutcome).toBe("bypassed");
    expect(byValue.get(REF.fin7SmishGateway)?.nativeBypassCause).toBe("proxy_policy_override");
    expect(byValue.get(REF.falsePositiveDns)?.dispositionOutcome).toBe("false_positive"); // from `disposition` field

    // ── Blocked known-bad → internal observation → act-now alert ─────────────
    expect(indicatorByValue(REF.apt29C2)?.internalObservation).toBe(true);
    expect(alertFor(alerts, REF.apt29C2)).toBeDefined();

    // ── Bypassed → control-gap escalation (critical · contain) ───────────────
    const fin7 = alertFor(alerts, REF.fin7SmishGateway)!;
    expect(indicatorByValue(REF.fin7SmishGateway)?.internalBypassed).toBe(true);
    expect(fin7.severity).toBe("critical");
    expect(fin7.recommendedActionKind).toBe("block");
    expect(fin7.recommendedAction).toMatch(/[Cc]ontain/);

    // ── Malware hash from a raw sha256 column still alerts ───────────────────
    expect(alertFor(alerts, REF.eicarSha256)).toBeDefined();

    // ── False positive (via `disposition` field) is suppressed ───────────────
    expect(alertFor(alerts, REF.falsePositiveDns)).toBeUndefined();

    // ── Untracked sighting: recorded as an observation, but never scored or
    //    alerted (we only act on indicators the tenant tracks) ───────────────
    expect(byValue.get(UNTRACKED_IP)?.dispositionOutcome).toBe("blocked");
    expect(indicatorByValue(UNTRACKED_IP)).toBeUndefined();
    expect(alertFor(alerts, UNTRACKED_IP)).toBeUndefined();

    console.log(
      `\nCAPTURED SPLUNK EXPORT — ${observations.length} observables from 7 rows (1 malformed dropped)\n` +
        `  scored: ${ingest.telemetryEvidenceCreated} · above floor: ${aboveFloor.length}\n` +
        alerts
          .map(
            (a) =>
              `  • ${a.severity.toUpperCase().padEnd(8)} ${a.kind.padEnd(9)} ${a.recommendedActionKind.padEnd(11)} ${a.indicatorValue}` +
              (a.internalBypassed ? "   ⚠ control bypass" : "")
          )
          .join("\n")
    );

    expect(alerts.length).toBeGreaterThan(0);
  });
});
