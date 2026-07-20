// AbuseIPDB report-comment classifier — identifies WHAT the reported activity is
// (attack type) and its DISPOSITION (did the attempts fail/get blocked, or
// succeed) by keyword-matching the free-text report comments and the structured
// category names. Identification only: this derives a descriptive profile and
// does NOT change the verdict score.

import type { AbuseIPDBReportRow } from "./abuseipdb-types";

export type AbuseIPDBActivityType =
  | "credential_bruteforce"
  | "port_scan"
  | "web_app_attack"
  | "exploit_attempt"
  | "spam"
  | "ddos"
  | "malware_c2"
  | "anon_proxy";

/** Was the reported activity blocked/failing, or did it land? */
export type AbuseIPDBDisposition = "failed" | "succeeded" | "mixed" | "unknown";

export interface AbuseIPDBActivitySignal {
  type: AbuseIPDBActivityType;
  label: string;
  /** Number of reports/categories whose text matched this activity. */
  hits: number;
}

export interface AbuseIPDBActivityProfile {
  /** Ranked identified activities (most-reported first). */
  activities: AbuseIPDBActivitySignal[];
  disposition: AbuseIPDBDisposition;
  /** Report comments that matched a failed/blocked marker. */
  failedCount: number;
  /** Report comments that matched a success marker. */
  succeededCount: number;
  /** How many report comments carried usable text. */
  commentSampleCount: number;
  /** Human-readable one-line identification. */
  summary: string;
}

// CONTRACT: these disposition phrases are emitted into the AbuseIPDB reputation
// claim summary and parsed back by the scoring layer. The stamped-phrase path is
// `abuseipdbFailedBlockedBruteforce` in lib/scoring-ip.ts; the legacy report-row
// fallback (`classifyAbuseIPDBActivityFromReportClaims` + `isFailedLowImpactActivity`)
// lives in assembleVerdict in lib/scoring.ts. If you change the wording here,
// update those parsers in the same commit or the dampener silently stops firing.
export const FAILED_DISPOSITION_PHRASE = "reported attempts failed/blocked";
export const SUCCEEDED_DISPOSITION_PHRASE = "reported attempts succeeded";
export const MIXED_DISPOSITION_PHRASE = "mixed success in reports";

/**
 * Activity types whose real-world impact is largely neutralized when the attempts
 * are blocked/failing — brute-force and scanning. The scoring dampener only fires
 * when the DOMINANT reported activity is one of these (a failed exploit or C2
 * beacon is a different severity story).
 */
export const LOW_IMPACT_WHEN_BLOCKED_TYPES: ReadonlySet<AbuseIPDBActivityType> =
  new Set<AbuseIPDBActivityType>(["credential_bruteforce", "port_scan"]);

export const ACTIVITY_LABELS: Record<AbuseIPDBActivityType, string> = {
  credential_bruteforce: "credential brute-force",
  port_scan: "port/host scanning",
  web_app_attack: "web-app attack",
  exploit_attempt: "exploit attempt",
  spam: "spam",
  ddos: "denial-of-service",
  malware_c2: "malware / C2",
  anon_proxy: "anonymizing proxy",
};

// Keyword patterns per activity type. Matched case-insensitively against the
// joined comment + category-name text of each report.
const ACTIVITY_PATTERNS: Array<{ type: AbuseIPDBActivityType; re: RegExp }> = [
  {
    type: "credential_bruteforce",
    re: /\b(brute[\s-]?force|failed password|invalid user|authentication failure|auth(?:entication)? failed|failed login|login attempt|dictionary attack|credential stuffing|pam_unix|sshd|ssh login|rdp|ftp login|smtp auth|imap|pop3|preauth)\b/i,
  },
  {
    type: "port_scan",
    re: /\b(port ?scan|portscanning|host scan|network scan|scanning|nmap|masscan|zmap|probe|sipvicious|connection attempt to (?:closed|filtered))\b/i,
  },
  {
    type: "web_app_attack",
    re: /\b(wp-login|xmlrpc|\/admin|\/wp-|phpmyadmin|sql ?injection|sqli|xss|cross[\s-]?site|lfi|rfi|path traversal|directory traversal|web app attack|malicious request|\.env|\/\.git)\b/i,
  },
  {
    type: "exploit_attempt",
    re: /\b(exploit|shellshock|log4j|log4shell|cve-\d{4}-\d+|proxyshell|remote code execution|\brce\b|deserialization|command injection)\b/i,
  },
  { type: "spam", re: /\b(spam|comment spam|form spam|email spam|blog spam|referrer spam)\b/i },
  {
    type: "ddos",
    re: /\b(ddos|d ?dos|denial[\s-]?of[\s-]?service|syn flood|udp flood|amplification|reflection attack)\b/i,
  },
  {
    type: "malware_c2",
    re: /\b(malware|command and control|\bc2\b|c&c|botnet|cobalt strike|beacon|trojan|ransomware|payload delivery)\b/i,
  },
  {
    type: "anon_proxy",
    re: /\b(open proxy|tor exit|tor node|anonymi[sz]er|vpn abuse|proxy abuse)\b/i,
  },
];

// Disposition markers. "failed/blocked" strongly dominates real SSH/RDP report
// text ("Failed password", "Invalid user", fail2ban), while success markers are
// rarer and stronger evidence of an actual foothold.
const FAILED_RE =
  /\b(failed password|invalid user|authentication failure|auth(?:entication)? failed|failed login|access denied|permission denied|connection closed|connection reset|disconnect(?:ed)?|preauth|banned|blocked|blacklisted|rejected|refused|dropped|fail2ban|too many authentication failures|closed by authenticating user)\b/i;

const SUCCESS_RE =
  /\b(accepted password|successful login|logged in|session opened|authentication succeeded|successful auth|compromised|valid credentials|foothold|shell obtained)\b/i;

function reportText(report: AbuseIPDBReportRow): string {
  return `${report.comment ?? ""} ${(report.categoryNames ?? []).join(" ")}`.trim();
}

/**
 * Identify the reported activity and its disposition from AbuseIPDB report
 * comments + category names. Returns null when there is no usable text to
 * classify (no comments and no categories).
 */
export function classifyAbuseIPDBActivity(
  reports: AbuseIPDBReportRow[],
  categorySummary: Array<{ id: number; name: string; count: number }> = []
): AbuseIPDBActivityProfile | null {
  const hitCounts = new Map<AbuseIPDBActivityType, number>();
  let failedCount = 0;
  let succeededCount = 0;
  let commentSampleCount = 0;

  for (const report of reports) {
    const text = reportText(report);
    if (!text) continue;
    const hasComment = Boolean(report.comment?.trim());
    if (hasComment) commentSampleCount += 1;

    for (const { type, re } of ACTIVITY_PATTERNS) {
      if (re.test(text)) hitCounts.set(type, (hitCounts.get(type) ?? 0) + 1);
    }

    // Disposition is judged from the comment text only — category names never
    // say whether an attempt landed.
    if (hasComment) {
      const failed = FAILED_RE.test(report.comment);
      const succeeded = SUCCESS_RE.test(report.comment);
      if (failed) failedCount += 1;
      if (succeeded) succeededCount += 1;
    }
  }

  // Fold in structured category names for activity typing (reliable signal even
  // when comments are terse). Categories do not inform disposition.
  for (const row of categorySummary) {
    for (const { type, re } of ACTIVITY_PATTERNS) {
      if (re.test(row.name)) hitCounts.set(type, (hitCounts.get(type) ?? 0) + row.count);
    }
  }

  const activities: AbuseIPDBActivitySignal[] = [...hitCounts.entries()]
    .map(([type, hits]) => ({ type, label: ACTIVITY_LABELS[type], hits }))
    .sort((a, b) => b.hits - a.hits);

  if (activities.length === 0 && commentSampleCount === 0) return null;

  let disposition: AbuseIPDBDisposition = "unknown";
  if (failedCount > 0 && succeededCount > 0) disposition = "mixed";
  else if (failedCount > 0) disposition = "failed";
  else if (succeededCount > 0) disposition = "succeeded";

  return {
    activities,
    disposition,
    failedCount,
    succeededCount,
    commentSampleCount,
    summary: describeActivityProfile(activities, disposition),
  };
}

// CONTRACT: mirrors the report-claim summary format written by the AbuseIPDB
// connector (`AbuseIPDB report: <categories> · reporter XX — <comment>` in
// connectors/abuseipdb.ts). This is the single canonical parser for that format —
// both the display layer (abuseipdb-display.ts) and the scoring fallback
// (scoring-ip.ts, via classifyAbuseIPDBActivityFromReportClaims) route through it.
// If the connector's claim wording changes, update this parser in the same commit.
const REPORT_CLAIM_PREFIX = /^AbuseIPDB report:\s*/i;

/**
 * Parse a persisted "AbuseIPDB report:" claim summary back into the row shape the
 * activity classifier consumes. Returns null when the string isn't a report claim
 * or carries no usable text. `reportedAt` is not encoded in the claim summary, so
 * the caller supplies it (defaults to empty — disposition/activity typing don't use it).
 */
export function parseReportClaimToRow(
  claimValue: string,
  reportedAt = ""
): AbuseIPDBReportRow | null {
  if (!REPORT_CLAIM_PREFIX.test(claimValue)) return null;
  const body = claimValue.replace(REPORT_CLAIM_PREFIX, "");
  const dash = body.indexOf(" — ");
  const head = dash >= 0 ? body.slice(0, dash) : body;
  const comment = dash >= 0 ? body.slice(dash + 3).trim() : "";

  const reporterMatch = head.match(/ · reporter ([A-Z]{2})$/i);
  const categoryPart = reporterMatch ? head.replace(/ · reporter [A-Z]{2}$/i, "") : head;
  const categoryNames = categoryPart
    .split(",")
    .map((c) => c.trim())
    .filter(Boolean);

  if (categoryNames.length === 0 && !comment) return null;

  return {
    reportedAt,
    comment,
    categoryIds: [],
    categoryNames: categoryNames.length > 0 ? categoryNames : ["uncategorized"],
    reporterCountryCode: reporterMatch?.[1],
  };
}

/**
 * Classify the activity profile directly from persisted "AbuseIPDB report:" claim
 * summaries (human_analyst_assertion evidence). Lets the scoring layer re-derive the
 * disposition the same way the UI does, so a legacy enrichment whose reputation claim
 * predates disposition-phrase stamping still gets the failed-disposition dampener.
 */
export function classifyAbuseIPDBActivityFromReportClaims(
  reportClaimValues: string[]
): AbuseIPDBActivityProfile | null {
  const rows = reportClaimValues
    .map((value) => parseReportClaimToRow(value))
    .filter((row): row is AbuseIPDBReportRow => row !== null);
  if (rows.length === 0) return null;
  return classifyAbuseIPDBActivity(rows);
}

/**
 * True when an activity profile reads as blocked/failing low-impact activity —
 * disposition "failed" and every DOMINANT activity (the top two the summary shows)
 * is brute-force / scanning. Mirrors the reputation-claim predicate
 * (`abuseipdbFailedBlockedBruteforce`): the dampener must not fire when a
 * higher-impact activity (failed exploit / web-app / C2 / DoS) is present.
 */
export function isFailedLowImpactActivity(profile: AbuseIPDBActivityProfile): boolean {
  if (profile.disposition !== "failed") return false;
  const dominant = profile.activities.slice(0, 2);
  if (dominant.length === 0) return false;
  return dominant.every((activity) => LOW_IMPACT_WHEN_BLOCKED_TYPES.has(activity.type));
}

function describeActivityProfile(
  activities: AbuseIPDBActivitySignal[],
  disposition: AbuseIPDBDisposition
): string {
  const head =
    activities.length === 0
      ? "unclassified abuse activity"
      : activities.slice(0, 2).map((a) => a.label).join(" + ");
  const dispositionPhrase =
    disposition === "failed"
      ? FAILED_DISPOSITION_PHRASE
      : disposition === "succeeded"
        ? SUCCEEDED_DISPOSITION_PHRASE
        : disposition === "mixed"
          ? MIXED_DISPOSITION_PHRASE
          : null;
  return dispositionPhrase ? `${head} — ${dispositionPhrase}` : head;
}
