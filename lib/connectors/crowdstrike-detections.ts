// CrowdStrike Falcon detections → NormalizedWorkspaceObservation.
//
// This is the interchangeability proof: a tenant on CrowdStrike (no Splunk)
// feeds the SAME detect-and-alert pipeline, because Falcon detections normalize
// into the exact same observation shape Splunk ES rows do. Only this file knows
// anything Falcon-specific; everything downstream (scoring → relevance → alerts)
// is vendor-agnostic.
//
// ── What Falcon data are we modelling? ──────────────────────────────────────
// The Detections/Alerts API returns detections, each with behaviors[] carrying
// an observable (ioc_type + ioc_value) and a pattern_disposition_details object
// describing what the sensor actually DID:
//
//   prevent / kill_process / quarantine_file / quarantine_machine → contained
//   policy_disabled                                               → a real gap
//   blocking_unsupported                                          → a real gap
//   detect (only)                                                 → saw, didn't stop
//
// That disposition axis is the same environment-truth signal Splunk's `action`
// gives us — Falcon's `policy_disabled` is a textbook control BYPASS.

import type { DispositionOutcome, IndicatorType } from "../types";
import type { NormalizedWorkspaceObservation } from "./types";
import { inferIndicatorTypeFromValue } from "./workspace-observation-map";
import { REF } from "../reference-iocs";

/** Falcon behavior — the per-observable record inside a detection. */
export interface FalconBehavior {
  ioc_type?: string; // "domain" | "sha256" | "md5" | "ipv4" | "ipv6" | "url"
  ioc_value?: string;
  timestamp?: string;
  pattern_disposition_details?: {
    detect?: boolean;
    prevent?: boolean;
    kill_process?: boolean;
    kill_subprocess?: boolean;
    quarantine_file?: boolean;
    quarantine_machine?: boolean;
    blocking_unsupported?: boolean;
    policy_disabled?: boolean;
  };
}

/** Falcon detection — the container the API returns in `resources[]`. */
export interface FalconDetection {
  detection_id?: string;
  composite_id?: string;
  device?: { device_id?: string; hostname?: string };
  max_severity_displayname?: string;
  created_timestamp?: string;
  behaviors?: FalconBehavior[];
}

const FALCON_TYPE_ALIASES: Record<string, IndicatorType> = {
  ipv4: "ip",
  ipv6: "ip",
  domain: "domain",
  url: "url",
  sha256: "hash_sha256",
  md5: "hash_md5",
};

function falconIndicatorType(nativeType: string | undefined, value: string): IndicatorType {
  if (nativeType) {
    const mapped = FALCON_TYPE_ALIASES[nativeType.toLowerCase()];
    if (mapped) return mapped;
  }
  return inferIndicatorTypeFromValue(value);
}

/** Map Falcon's pattern_disposition_details to our disposition vocabulary. */
export function mapFalconDisposition(
  d: FalconBehavior["pattern_disposition_details"]
): { outcome: DispositionOutcome; cause?: string } {
  if (!d) return { outcome: "pending" };
  const contained =
    d.prevent || d.kill_process || d.kill_subprocess || d.quarantine_file || d.quarantine_machine;
  if (contained) return { outcome: "blocked" };
  // Detected but NOT contained → a control gap (a bypass), with the reason.
  if (d.policy_disabled) return { outcome: "bypassed", cause: "policy_disabled" };
  if (d.blocking_unsupported) return { outcome: "bypassed", cause: "blocking_unsupported" };
  if (d.detect) return { outcome: "bypassed", cause: "detect_only" };
  return { outcome: "pending" };
}

// Which disposition wins when the same IOC appears on multiple hosts/detections:
// a bypass anywhere is the signal that matters most.
const DISPOSITION_RANK: Record<string, number> = {
  bypassed: 3,
  blocked: 2,
  pending: 1,
};

/** Aggregate Falcon detections into one observation per observable. */
export function normalizeFalconDetections(
  detections: FalconDetection[],
  workspaceId: string,
  lastPullAt?: string
): NormalizedWorkspaceObservation[] {
  const byKey = new Map<
    string,
    {
      type: IndicatorType;
      value: string;
      count: number;
      first?: string;
      last?: string;
      outcome: DispositionOutcome;
      cause?: string;
    }
  >();

  for (const det of detections) {
    for (const b of det.behaviors ?? []) {
      const value = (b.ioc_value ?? "").trim();
      if (!value) continue;
      const type = falconIndicatorType(b.ioc_type, value);
      const ts = b.timestamp ?? det.created_timestamp;
      const { outcome, cause } = mapFalconDisposition(b.pattern_disposition_details);
      const key = `${type}:${value}`;
      const cur = byKey.get(key);
      if (!cur) {
        byKey.set(key, { type, value, count: 1, first: ts, last: ts, outcome, cause });
      } else {
        cur.count += 1;
        if (ts && (!cur.first || ts < cur.first)) cur.first = ts;
        if (ts && (!cur.last || ts > cur.last)) cur.last = ts;
        if ((DISPOSITION_RANK[outcome] ?? 0) > (DISPOSITION_RANK[cur.outcome] ?? 0)) {
          cur.outcome = outcome;
          cur.cause = cause;
        }
      }
    }
  }

  const observations: NormalizedWorkspaceObservation[] = [];
  for (const agg of byKey.values()) {
    const last = agg.last ? new Date(agg.last).toISOString() : undefined;
    if (lastPullAt && last && new Date(last).getTime() <= new Date(lastPullAt).getTime()) continue;
    const day = last?.slice(0, 10) ?? "nodate";
    observations.push({
      externalId: `crowdstrike:${workspaceId}:${agg.type}:${agg.value}:${day}`,
      workspaceId,
      indicatorType: agg.type,
      indicatorValue: agg.value,
      observed: true,
      encounterCount: agg.count,
      firstObservedAt: agg.first ? new Date(agg.first).toISOString() : last,
      lastObservedAt: last,
      dispositionOutcome: agg.outcome,
      nativeBypassCause: agg.cause,
    });
  }
  return observations;
}

/** Deterministic Falcon detections for the adapter's fixture (unconfigured)
 *  pull — realistic behaviors on the shared REF.* demo IOCs. */
export function crowdstrikeDetectionsFixture(): FalconDetection[] {
  const now = new Date().toISOString();
  const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
  return [
    {
      detection_id: "ldt:fixture:apt29",
      device: { hostname: "WIN-EXEC-04" },
      max_severity_displayname: "High",
      created_timestamp: hoursAgo(2),
      behaviors: [
        {
          ioc_type: "ipv4",
          ioc_value: REF.apt29C2,
          timestamp: hoursAgo(2),
          pattern_disposition_details: { detect: true, prevent: true },
        },
      ],
    },
    {
      detection_id: "ldt:fixture:fin7",
      device: { hostname: "WIN-FIN-2291" },
      max_severity_displayname: "Critical",
      created_timestamp: hoursAgo(1),
      behaviors: [
        {
          ioc_type: "ipv4",
          ioc_value: REF.fin7SmishGateway,
          timestamp: hoursAgo(1),
          // Detected but NOT prevented — prevention policy disabled = control gap.
          pattern_disposition_details: { detect: true, policy_disabled: true },
        },
      ],
    },
    {
      detection_id: "ldt:fixture:malware",
      device: { hostname: "WIN-FIN-2291" },
      max_severity_displayname: "High",
      created_timestamp: now,
      behaviors: [
        {
          ioc_type: "sha256",
          ioc_value: REF.eicarSha256,
          timestamp: now,
          pattern_disposition_details: { detect: true, quarantine_file: true },
        },
      ],
    },
  ];
}
