// Realistic Splunk Enterprise Security feed scenarios — a simulated Splunk feed
// for exercising the detect-and-alert pipeline end-to-end WITHOUT a live tenant.
//
// ── What real Splunk ES data are we modelling? ──────────────────────────────
// Our Splunk adapter pulls from a scheduled/notable search of the form:
//
//   search index=notable <time-window> <ioc-clause>
//     | stats count as count earliest(_time) as first_time
//             latest(_time) as _time latest(action) as action
//       by indicator indicator_type
//
// So each result row is one IOC observed in the customer's environment over the
// window, with an encounter count and the control's disposition. The columns we
// consume (see workspace-observation-map.ts) come from Splunk CIM / ES fields:
//
//   indicator / ioc              — the observable (CIM: often src, dest, url, file_hash)
//   indicator_type / ioc_type    — ip | domain | url | sha256 | md5 | …
//   src_ip / dest_ip / url /     — raw CIM columns when a search doesn't alias to `indicator`
//     domain / file_hash / sha256
//   count                        — encounters in the window (| stats count)
//   first_time / _time           — first / latest sighting (epoch or ISO)
//   action                       — CIM action: blocked | allowed | … (control disposition)
//   disposition / status         — ES Incident Review disposition / notable status
//   failure_reason               — why a control let it through (our bypass-cause field)
//
// ── The disposition axis (our environment-truth signal) ─────────────────────
// This is the asymmetry: vendor feeds say "this IOC is bad globally"; Splunk
// tells us what actually happened HERE. `action`/`disposition`/`status` map to
// DispositionOutcome (workspace-observation-map.mapSplunkDispositionOutcome):
//
//   blocked        control caught it        → confirm scope, controls working
//   bypassed       control let it through   → HIGHEST signal: a real gap
//   false_positive analyst dispositioned FP → SUPPRESS (never scores/alerts)
//   pending/open   under triage             → still weigh, decision pending
//   no_encounter   searched, not seen       → no environment signal
//
// IOC values are the shared REF.* demo indicators so they line up with the
// seeded tenant inventory (createDemoTenantData) — an observation only moves
// scoring when it matches an indicator the tenant already tracks.

import { REF } from "../../reference-iocs";

/** One Splunk search-export result row (the `results[]` shape from
 *  POST /services/search/jobs/export?output_mode=json). All-strings, as Splunk
 *  returns them. */
export interface SplunkExportRow {
  indicator?: string;
  indicator_type?: string;
  ioc?: string;
  ioc_type?: string;
  src_ip?: string;
  dest_ip?: string;
  domain?: string;
  url?: string;
  file_hash?: string;
  sha256?: string;
  count?: string;
  _time?: string;
  first_time?: string;
  action?: string;
  disposition?: string;
  status?: string;
  failure_reason?: string;
}

export interface SplunkScenario {
  key: string;
  /** One-line analyst-readable description of what this row represents. */
  label: string;
  /** What the pipeline SHOULD do with it — the assertion intent. */
  expectation: string;
  rows: SplunkExportRow[];
}

const now = Date.now();
const iso = (msAgo: number) => new Date(now - msAgo).toISOString();
const HOUR = 3_600_000;

/** Individually-named scenarios, each isolating one disposition/type behaviour. */
export const SPLUNK_SCENARIOS: Record<string, SplunkScenario> = {
  // 1) Known-bad C2, control caught it, but seen a LOT. Controls working — we
  //    still alert to confirm scope (net-new/investigate), not to enforce.
  blockedHighVolume: {
    key: "blockedHighVolume",
    label: `APT29 C2 ${REF.apt29C2} — blocked ×14 at the perimeter`,
    expectation: "internalObservation=true, high count → act-now alert (investigate scope)",
    rows: [
      {
        indicator: REF.apt29C2,
        indicator_type: "ip",
        count: "14",
        first_time: iso(20 * HOUR),
        _time: iso(1 * HOUR),
        action: "blocked",
      },
    ],
  },

  // 2) The money scenario. A known-bad IOC the control LET THROUGH. This is the
  //    real environment gap — highest-value alert.
  bypassedControlGap: {
    key: "bypassedControlGap",
    label: `FIN7 gateway ${REF.fin7SmishGateway} — BYPASSED (proxy policy override)`,
    expectation: "bypassed disposition → internalObservation=true, highest source confidence → act-now alert",
    rows: [
      {
        indicator: REF.fin7SmishGateway,
        indicator_type: "ip",
        count: "3",
        first_time: iso(6 * HOUR),
        _time: iso(30 * 60_000),
        action: "bypassed",
        failure_reason: "proxy_policy_override",
      },
    ],
  },

  // 3) Analyst dispositioned this as a false positive in ES Incident Review.
  //    Must be SUPPRESSED — no evidence, no score bump, no alert. Proves we
  //    don't manufacture noise from benign environment hits.
  falsePositiveSuppressed: {
    key: "falsePositiveSuppressed",
    label: `Benign resolver ${REF.falsePositiveDns} — 22 hits, dispositioned FALSE POSITIVE`,
    expectation: "false_positive → does NOT qualify for scoring → no telemetry evidence, no alert",
    rows: [
      {
        indicator: REF.falsePositiveDns,
        indicator_type: "ip",
        count: "22",
        _time: iso(2 * HOUR),
        action: "false_positive",
      },
    ],
  },

  // 4) Vendors underrate this staging IP, but our environment blocked it 40×.
  //    Internal telemetry outweighs weak vendor context → net-new escalation.
  netNewUnderrated: {
    key: "netNewUnderrated",
    label: `Volt Typhoon staging ${REF.voltStaging} — blocked ×40 (vendors underrate)`,
    expectation: "heavy internal blocks on a low-vendor-score IOC → net-new act-now alert",
    rows: [
      {
        indicator: REF.voltStaging,
        indicator_type: "ip",
        count: "40",
        first_time: iso(18 * HOUR),
        _time: iso(15 * 60_000),
        action: "blocked",
      },
    ],
  },

  // 5) Type coverage: a malware hash pulled from a raw `file_hash` column (no
  //    explicit indicator_type — the normalizer infers sha256 from the value).
  malwareHashBlocked: {
    key: "malwareHashBlocked",
    label: `Malware hash ${REF.eicarSha256.slice(0, 12)}… — blocked on endpoint ×6`,
    expectation: "file_hash column + type inference → hash_sha256 observation → act-now alert",
    rows: [
      {
        file_hash: REF.eicarSha256,
        count: "6",
        first_time: iso(9 * HOUR),
        _time: iso(2 * HOUR),
        action: "blocked",
      },
    ],
  },

  // 6) A phishing URL that slipped past TLS inspection (bypassed). URL pulled
  //    from the raw `url` column.
  phishUrlBypassed: {
    key: "phishUrlBypassed",
    label: `Phishing URL ${REF.pdfLureUrl} — BYPASSED (tls inspection gap)`,
    expectation: "url column, bypassed → internalObservation=true → act-now alert",
    rows: [
      {
        url: REF.pdfLureUrl,
        count: "2",
        _time: iso(3 * HOUR),
        action: "bypassed",
        failure_reason: "tls_inspection_gap",
      },
    ],
  },

  // 7) High-volume mass scanner. Blocked, but it's internet-background-noise.
  //    Volume alone must NOT manufacture urgency (mass-scanner suppression).
  scannerNoise: {
    key: "scannerNoise",
    label: `Internet scanner ${REF.censysScanner} — blocked ×120 (background noise)`,
    expectation: "high volume but mass-scanner → stays low relevance, not an act-now alert",
    rows: [
      {
        src_ip: REF.censysScanner,
        count: "120",
        _time: iso(1 * HOUR),
        action: "blocked",
      },
    ],
  },
};

/** A realistic single daily export — the meaningful signals a scheduled search
 *  would return in one pull (excludes the isolated FP/scanner edge cases, which
 *  we test on their own). */
export const SPLUNK_DAILY_PULL: SplunkExportRow[] = [
  ...SPLUNK_SCENARIOS.blockedHighVolume.rows,
  ...SPLUNK_SCENARIOS.bypassedControlGap.rows,
  ...SPLUNK_SCENARIOS.netNewUnderrated.rows,
  ...SPLUNK_SCENARIOS.malwareHashBlocked.rows,
  ...SPLUNK_SCENARIOS.phishUrlBypassed.rows,
  // included to prove they're filtered out even in a mixed pull:
  ...SPLUNK_SCENARIOS.falsePositiveSuppressed.rows,
  ...SPLUNK_SCENARIOS.scannerNoise.rows,
];

/** Wrap rows in the JSON body Splunk's export endpoint returns, for mocking
 *  `fetch` in tests exactly as the live adapter would receive it. */
export function splunkExportResponseBody(rows: SplunkExportRow[]): string {
  return JSON.stringify({ results: rows });
}
