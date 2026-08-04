// Indicator response guidance — composes the "what does this mean for me, and what
// do I do" analyst layer from signals the engine ALREADY computed but previously
// dropped before the analyst/agent could see them. Pure and read-only: it derives
// from a finished Verdict + EnrichmentResult and NEVER changes the score. Every
// field is structurally conditional — absent when the evidence for it is absent, so
// this narrows rather than dumps.
//
// Maps to the five "genuine gaps" on shared-infra IPs like 176.123.5.126:
//   severityReframe  — separates "malicious actor" from "operational severity to you"
//   bandBasis        — states how the band was established (which dimensions agreed, the floor they set, and its limitation)
//   decisiveThread   — surfaces OTX campaign attribution as a score-neutral prompt (#5)
//   pivots           — passive-DNS + ASN/CIDR scope pivots (#6)
//   temporal         — first/last-seen lifecycle (#7)
//   disposition      — compromise/exploited-host axis (#8)
//   nextSteps        — perimeter question, enforcement, detection guidance (#9)

import type { AbuseIPDBIndicatorContext } from "@/lib/connectors/abuseipdb-types";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import { isInterestingDnsPivot } from "@/lib/dns-pivot-signal";
import type { IndicatorSuggestedStep } from "@/lib/indicator-suggested-actions";
import { bucketFromScore, bucketLabel } from "@/lib/scoring";
import type { NormalizedClaim } from "@/lib/connectors/types";
import type {
  DispositionClass,
  IndicatorType,
  Verdict,
} from "@/lib/types";
import type { VerdictGlance } from "@/lib/verdict-glance";

/**
 * Composer version — stamps which composer produced the guidance TEXT. This is
 * DELIBERATELY OUTSIDE the verdict hash: the verdict is the reproducible artifact,
 * guidance is a LIVE INTERPRETATION of it. Identical evidence yields identical
 * guidance only for a given composer version; a wording change here must NOT alter
 * a permalink's reproducible core. Bump on any change to the emitted prose/ranking
 * so a reader can tell which composer wrote what they're seeing. Not a scoring input.
 */
export const RESPONSE_GUIDANCE_VERSION = "rg-1.5.0";

/** Two-dimensional read: "is it malicious" is orthogonal to "does it matter to you". */
export interface SeverityReframe {
  /** The actor read from the severity bucket. */
  actor: "malicious" | "suspicious" | "clean_leaning";
  /** Ranked, deduped qualifiers on operational severity (blocked / opportunistic / no-compromise). */
  operationalSeverity: string[];
  /** The EVIDENCE for "scanned everyone vs targeted you": reporter + distinct-country breadth. */
  targetingBreadth: string | null;
  /** True when the reframe asserts the activity is opportunistic scanning / brute-force,
   *  NOT targeted at this reader. Structured so the coherence invariant can catch a
   *  decisiveThread that asserts targeted exploitation on the same payload without
   *  string-matching the prose. */
  assertsUntargeted: boolean;
  /** Composed one-line reframe. */
  line: string;
}

/** How the band was established — the score's *basis*, stated as policy, not
 *  confession. Populated when a floor rule set the band; the line always names the
 *  dimensions that agreed AND the limitation of that agreement (corroborated
 *  reputation is a minimum band, not a targeting/impact claim). Named `bandBasis`
 *  (not `floorHonesty`) so it reads as "here's how this band was established",
 *  which generalizes to composed scores too. */
export interface BandBasis {
  /** Which floor established the band. */
  floor:
    | "ip_reputation_high"
    | "ip_corroborated_medium"
    | "authoritative_verdict"
    | "malicious_evidence"
    | "dropper_url";
  bucketLabel: string;
  /** The basis stated as intent: which dimensions agreed, the band they set, and
   *  what that agreement does and does not mean. */
  line: string;
  /** What held the score down, if anything (from glance-why). */
  heldBack: string | null;
}

/** Score-neutral campaign attribution — the one thread that could change the read. */
export interface DecisiveThread {
  /** Full context chip list — named references, generic descriptors, ATT&CK IDs. */
  attribution: string[];
  /** ONLY the genuine software / campaign / adversary references that anchor the
   *  targeted-exploitation prompt. The thread only exists when this is non-empty —
   *  it is the structural guarantee that "decisive thread" means "there is a real
   *  campaign thread here", not "we found some tags". */
  named: string[];
  /** The intelligence-requirement prompt. */
  line: string;
}

export interface GuidancePivot {
  kind: "passive_dns" | "infrastructure";
  title: string;
  detail: string;
}

export interface GuidanceTemporal {
  firstSeen: string | null;
  lastSeen: string | null;
  maliciousAgeDays: number | null;
  cleanSupersedesMalicious: boolean;
  line: string;
}

export interface GuidanceDisposition {
  class: DispositionClass;
  headline: string;
  drivers: string[];
}

export interface IndicatorResponseGuidance {
  /** Which composer produced this text. Live-interpretation stamp, NOT part of the
   *  reproducible verdict artifact — see RESPONSE_GUIDANCE_VERSION. */
  guidanceVersion: string;
  severityReframe: SeverityReframe | null;
  bandBasis: BandBasis | null;
  decisiveThread: DecisiveThread | null;
  pivots: GuidancePivot[];
  temporal: GuidanceTemporal | null;
  disposition: GuidanceDisposition | null;
  nextSteps: IndicatorSuggestedStep[];
}

/** Pull the structured AbuseIPDB context off whichever claim carries it. */
function findAbuseContext(claims: NormalizedClaim[]): AbuseIPDBIndicatorContext | null {
  for (const claim of claims) {
    const ctx = claim.hints?.abuseipdb;
    if (ctx) return ctx;
  }
  return null;
}

/** VirusTotal network entity metadata (asn / asOwner / network CIDR) off any claim. */
function findVtNetwork(
  claims: NormalizedClaim[]
): { asn?: number; asOwner?: string; network?: string } | null {
  for (const claim of claims) {
    const md = claim.hints?.vtMetadata;
    if (md && (md.asn != null || md.network || md.asOwner)) {
      return { asn: md.asn, asOwner: md.asOwner, network: md.network };
    }
  }
  return null;
}

/** Passive-DNS peers (domain resolved on this IP), deduped, freshest observedAt kept. */
function findPassiveDns(
  claims: NormalizedClaim[]
): Array<{ value: string; observedAt?: string }> {
  const byValue = new Map<string, { value: string; observedAt?: string }>();
  for (const claim of claims) {
    for (const assoc of claim.hints?.associatedIndicators ?? []) {
      if (assoc.relation !== "passive_dns") continue;
      const existing = byValue.get(assoc.value);
      if (!existing || (assoc.observedAt ?? "") > (existing.observedAt ?? "")) {
        byValue.set(assoc.value, { value: assoc.value, observedAt: assoc.observedAt });
      }
    }
  }
  return [...byValue.values()];
}

interface OtxAttribution {
  /** Every attribution token — named items, generic category descriptors, and
   *  ATT&CK technique IDs. Surfaced as the decisive-thread chip list / correlate
   *  step, where a descriptor like "file transfer software" is useful context. */
  all: string[];
  /** ONLY the decision-relevant NAMED items — malware families, tagged software /
   *  campaign labels, adversaries. Excludes generic ATT&CK IDs AND generic category
   *  descriptors, so the "do you run X?" prose prompt lists candidate software /
   *  campaign names, not category words that every analyst already knows. */
  named: string[];
}

/**
 * Generic security-category descriptors that are NOT software / campaign names.
 * They ride along as context chips (in `all`) but must stay OUT of the `named`
 * prose prompt, where "if any of these — file transfer software, vulnerability —
 * matches your stack" dilutes the actionable "do you run Cleo / LexiCom?" question.
 * Display-layer curation only — this NEVER touches scoring. Extend as new generic
 * pulse tags surface; it is deliberately a small stoplist of obvious category
 * words, not an attempt to enumerate every descriptor.
 */
const GENERIC_ATTRIBUTION_TAGS = new Set<string>([
  "vulnerability", "vulnerabilities", "exploit", "exploits", "exploitation",
  "malware", "ransomware", "trojan", "backdoor", "botnet", "rootkit", "worm",
  "spyware", "adware", "stealer", "infostealer", "loader", "dropper", "downloader",
  "rat", "apt", "c2", "cnc", "phishing", "scam", "spam", "scanner", "scanning",
  "bruteforce", "brute force", "brute-force", "ddos", "cryptominer", "miner",
  "software", "file transfer software", "tool", "tools", "framework", "utility",
  "campaign", "threat", "threat actor", "cve", "exploit kit", "0day", "zero-day",
]);

function isGenericAttributionTag(value: string): boolean {
  return GENERIC_ATTRIBUTION_TAGS.has(value.trim().toLowerCase());
}

/**
 * Structural classes that are NEVER a "does this match your stack?" candidate, encoded
 * as categories rather than a growing stoplist (the stoplist is the safety net; the
 * classes are the actual test). Each is a reason a token can look like a named software
 * reference in a pulse tag while being nothing an analyst runs in the sense the prompt
 * means. Display-layer curation only — this NEVER touches scoring.
 */
// Defensive sensors — the honeypots that CAUGHT the IP, not the attacker's target software.
const DEFENSIVE_SENSOR_TAGS = new Set<string>([
  "honeypot", "honeynet", "cowrie", "opencanary", "dionaea", "tpot", "t-pot",
  "kippo", "glastopf", "honeyd", "conpot", "thug",
]);
// Bare protocols / services — everyone runs these; "match your stack" is meaningless.
const BARE_PROTOCOL_TAGS = new Set<string>([
  "ssh", "rdp", "telnet", "smb", "ftp", "ftps", "sftp", "http", "https", "dns",
  "smtp", "imap", "pop3", "snmp", "vnc", "ldap", "ntp", "sip", "mysql", "mssql", "redis",
]);
// Activity words — brute/scan/attack verbs that, combined with a protocol, form an
// activity descriptor ("SSH Brute-Force") rather than a product name.
const ACTIVITY_WORDS = new Set<string>([
  "brute", "force", "bruteforce", "scan", "scanning", "scanner", "attack", "attacker",
  "attempt", "attempts", "login", "credential", "credentials", "stuffing", "probe",
  "probing", "flood", "spray", "spraying", "abuse", "malicious",
]);

function isDefensiveSensorTag(value: string): boolean {
  return DEFENSIVE_SENSOR_TAGS.has(value.trim().toLowerCase());
}
function isBareProtocolTag(value: string): boolean {
  return BARE_PROTOCOL_TAGS.has(value.trim().toLowerCase());
}
/** Vendor / engine detection labels — `#LowFi:BRUTE:Win32/Iminent`, `Trojan:Win32/Foo`,
 *  `HEUR:Backdoor.Linux.Mirai`. Pattern-matched by SHAPE (the `#`-prefix generalizes
 *  better than any list; the signature colon-form is a fallback), so it catches labels
 *  from any source — including the authoritative summary segment — because a detection
 *  string is never a product name regardless of where OTX stamped it. */
function isVendorDetectionLabel(value: string): boolean {
  const v = value.trim();
  if (!v) return false;
  if (v.startsWith("#")) return true;
  // Category:Platform/Name signature shape — require a colon AND a platform/heuristic
  // token so real campaign names with punctuation ("actor FIN7", "cve-2024-50623") pass.
  if (
    v.includes(":") &&
    /\b(win32|win64|linux|osx|macos|android|unix|trojan|backdoor|worm|virus|heur|generic|riskware|hacktool|brute|exploit|dropper)\b/i.test(
      v
    )
  ) {
    return true;
  }
  return false;
}
/** Activity descriptor — a multi-word phrase built ONLY from protocols + activity/generic
 *  words ("SSH Brute-Force", "RDP scan"). Generalizes the generic-tag filter to phrases
 *  instead of enumerating each one. A single word ("cowrie") is handled by its own class. */
function isActivityDescriptor(value: string): boolean {
  const words = value.toLowerCase().split(/[\s/_-]+/).filter(Boolean);
  if (words.length < 2) return false;
  return words.every(
    (w) =>
      BARE_PROTOCOL_TAGS.has(w) || ACTIVITY_WORDS.has(w) || GENERIC_ATTRIBUTION_TAGS.has(w)
  );
}

/** The structural test: a token survives as a GENUINE software / campaign / adversary
 *  reference only if it is none of the non-named classes. Applied to the final named
 *  list from every source — if nothing survives, there is no decisive thread. */
function isGenuineNamedReference(value: string): boolean {
  return (
    !isGenericAttributionTag(value) &&
    !isDefensiveSensorTag(value) &&
    !isBareProtocolTag(value) &&
    !isVendorDetectionLabel(value) &&
    !isActivityDescriptor(value)
  );
}

/** Case-insensitive de-dup that keeps the first-seen display casing (so a
 *  proper-cased summary name "Cleo" wins over the lowercased tag "cleo"). */
function addToken(seen: Set<string>, out: string[], raw: string, cap: number): void {
  const value = raw.trim();
  if (!value) return;
  const key = value.toLowerCase();
  if (seen.has(key)) return;
  if (out.length >= cap) return;
  seen.add(key);
  out.push(value);
}

/** Parse OTX threat attribution. Reads both the stamped
 *  "OTX: malware: … · adversary: … · ATT&CK: …" summary AND the structured hints
 *  (`hints.malwareFamilies`, `hints.tags`) — the real record carries the named
 *  software/campaign (cleo, lexicom) in tags, not the summary. The summary segments
 *  are OTX-structured and authoritative, so they are never treated as generic; only
 *  freeform tags are split into named-vs-descriptor. Never invents — reads only what
 *  OTX actually stamped, so a name is displayed with the casing the feed gave it. */
function findOtxAttribution(claims: NormalizedClaim[]): OtxAttribution {
  const NAMED_CAP = 6;
  const CONTEXT_CAP = 4;
  const seen = new Set<string>();
  const named: string[] = [];
  const descriptors: string[] = [];
  const attack: string[] = [];
  const attackSeen = new Set<string>();
  for (const claim of claims) {
    const summary = claim.claimSummary ?? "";
    const isOtx = /^OTX:/i.test(summary) || claim.claimType === "ttp_observation";
    if (!isOtx) continue;
    const malware = summary.match(/malware:\s*([^·]+)/i);
    if (malware) malware[1].split(",").forEach((s) => addToken(seen, named, s, NAMED_CAP));
    const adversary = summary.match(/adversary:\s*([^·]+)/i);
    if (adversary)
      adversary[1].split(",").forEach((s) => {
        const t = s.trim();
        if (t) addToken(seen, named, `actor ${t}`, NAMED_CAP);
      });
    const attackSeg = summary.match(/ATT&CK:\s*([^·]+)/i);
    if (attackSeg)
      attackSeg[1].split(",").forEach((s) => {
        const t = s.trim();
        if (!t) return;
        const token = `ATT&CK ${t}`;
        if (attackSeen.has(token.toLowerCase())) return;
        attackSeen.add(token.toLowerCase());
        attack.push(token);
      });
    // Structured hints — the named families the summary may omit (proper-cased).
    for (const fam of claim.hints?.malwareFamilies ?? []) addToken(seen, named, fam, NAMED_CAP);
    // Freeform pulse tags — obvious category words route straight to descriptors; the
    // rest are candidate named and get gated below (a sensor / protocol / detection
    // label can slip past an exact stoplist match but not the structural class test).
    for (const tag of claim.hints?.tags ?? []) {
      if (isGenericAttributionTag(tag)) addToken(seen, descriptors, tag, CONTEXT_CAP);
      else addToken(seen, named, tag, NAMED_CAP);
    }
  }
  // Structural gate: keep only genuine software / campaign / adversary references in
  // `named`; demote everything else (defensive sensors, bare protocols, vendor detection
  // labels, activity phrases) to context chips. Applied to ALL sources — a `#Label` from
  // the authoritative summary is still not a product name. This is what makes the empty
  // case honest: no genuine anchor ⇒ named is empty ⇒ no decisive thread.
  const genuineNamed: string[] = [];
  for (const token of named) {
    if (isGenuineNamedReference(token)) genuineNamed.push(token);
    else if (!descriptors.some((d) => d.toLowerCase() === token.toLowerCase())) {
      descriptors.push(token);
    }
  }
  return { all: [...genuineNamed, ...descriptors, ...attack], named: genuineNamed };
}

/** True when NO source placed C2 / malware-hosting / a scored campaign on the host. */
function hasNoCompromiseEvidence(claims: NormalizedClaim[], verdict: Verdict): boolean {
  if (verdict.assembly.dropperUrlFloor != null) return false;
  return !claims.some(
    (c) =>
      c.signal === "supporting" &&
      (c.claimType === "malware_association" ||
        c.claimType === "campaign_association" ||
        c.claimType === "sandbox_detonation")
  );
}

function distinctCountries(ctx: AbuseIPDBIndicatorContext): number {
  const codes = new Set<string>();
  for (const report of ctx.reports ?? []) {
    if (report.reporterCountryCode) codes.add(report.reporterCountryCode.toUpperCase());
  }
  return codes.size;
}

function buildSeverityReframe(
  verdict: Verdict,
  claims: NormalizedClaim[],
  abuse: AbuseIPDBIndicatorContext | null
): SeverityReframe | null {
  const bucket = bucketFromScore(verdict.score);
  const actor: SeverityReframe["actor"] =
    bucket === "critical" || bucket === "high"
      ? "malicious"
      : bucket === "medium"
        ? "suspicious"
        : "clean_leaning";

  const qualifiers: string[] = [];

  // "Every reported attempt blocked/failed" — only when AbuseIPDB disposition says so.
  const blocked = abuse?.activityProfile?.disposition === "failed";
  if (blocked) qualifiers.push("every reported attempt was blocked or failed");

  // "Opportunistic scanning, not targeting" — GreyNoise scanner / mass-scanner ceiling /
  //  scan+brute-force activity. Only assert when a real scanner signal is present.
  const scanActivity = abuse?.activityProfile?.activities?.some(
    (a) => a.type === "port_scan" || a.type === "credential_bruteforce"
  );
  const massScanner =
    verdict.assembly.massScannerCeiling != null ||
    claims.some((c) => c.hints?.isMassScanner === true);
  if (massScanner || scanActivity) {
    qualifiers.push("activity is opportunistic scanning / brute-force, not targeted at you");
  }

  // Negative evidence — no C2 / hosting / compromise anywhere.
  if (hasNoCompromiseEvidence(claims, verdict)) {
    qualifiers.push("no source placed C2, malware-hosting, or a successful compromise here");
  }

  // Targeting breadth — the EVIDENCE for indiscriminate vs targeted.
  let targetingBreadth: string | null = null;
  if (abuse) {
    const reporters = abuse.numDistinctUsers ?? abuse.totalReports;
    const countries = distinctCountries(abuse);
    const window =
      abuse.maxAgeInDays != null ? ` (${abuse.maxAgeInDays}d)` : "";
    const metric =
      abuse.numDistinctUsers != null
        ? `${abuse.numDistinctUsers} distinct reporters${window}`
        : `${abuse.totalReports} reports${window}`;
    if (reporters && reporters > 1) {
      targetingBreadth =
        countries > 1
          ? `${metric} across ${countries} countries — reported broadly, not just by you`
          : metric;
    }
  }

  // Only surface the reframe when there is a genuine gap to name: a malicious/suspicious
  // actor whose operational severity is qualified. No qualifiers ⇒ the bucket is the story.
  if (qualifiers.length === 0 && !targetingBreadth) return null;
  if (actor === "clean_leaning") return null;

  const actorPhrase =
    actor === "malicious" ? "Malicious actor" : "Suspicious actor";
  const severityHint =
    blocked || massScanner || scanActivity ? "low operational severity to you" : "severity depends on your exposure";
  const evidenceTail = [targetingBreadth, ...qualifiers].filter(Boolean).join("; ");
  const line = `${actorPhrase}, ${severityHint}${evidenceTail ? `: ${evidenceTail}.` : "."}`;

  return {
    actor,
    operationalSeverity: qualifiers,
    targetingBreadth,
    assertsUntargeted: Boolean(massScanner || scanActivity),
    line,
  };
}

function buildBandBasis(
  verdict: Verdict,
  glanceWhy: VerdictGlance | null
): BandBasis | null {
  const a = verdict.assembly;
  const label = bucketLabel(bucketFromScore(verdict.score));
  const heldBack = glanceWhy?.heldBack?.phrase ?? null;

  let floor: BandBasis["floor"] | null = null;
  let meaning = "";

  if (a.ipReputationFloor != null) {
    floor = "ip_reputation_high";
    const dims = a.ipReputationFloorDimensions ?? 3;
    meaning =
      `${dims} independent reputation dimensions agree — community abuse reports (AbuseIPDB), multi-engine detection ` +
      `(VirusTotal), and an internet-scanning sensor (GreyNoise) — which sets a ${label} floor. That agreement is about ` +
      `reputation and noise, not targeting or impact: corroborated reputation establishes a minimum band, and reaching ` +
      `Critical requires evidence of impact, not more sources saying the same thing.`;
  } else if (a.ipCorroboratedFloor != null) {
    floor = "ip_corroborated_medium";
    meaning =
      `Corroborating reputation sources agree, which sets a ${label} ("investigate") floor. Corroborated reputation ` +
      `establishes a minimum band worth a look; moving above it takes evidence of impact, not additional sources ` +
      `reporting the same reputation.`;
  } else if (a.authoritativeVerdictFloor != null) {
    floor = "authoritative_verdict";
    meaning =
      `A single authoritative source (curated malware/C2 attribution, Google Safe Browsing, or OpenPhish) named this ` +
      `indicator, which sets a ${label} floor. One authoritative determination establishes the band on its own; ` +
      `corroboration would raise confidence, not the floor.`;
  } else if (a.maliciousEvidenceFloor != null) {
    floor = "malicious_evidence";
    const corr = a.maliciousFloorCorroborators ?? 1;
    meaning =
      `First-party malicious evidence (${corr === 2 ? "two agreeing dimensions" : "a single dimension"}: VT AV consensus ` +
      `and/or a malicious sandbox detonation) sets a ${label} floor. The band scales with the number of independent such ` +
      `dimensions — impact evidence is what carries it higher.`;
  } else if (a.dropperUrlFloor != null) {
    floor = "dropper_url";
    meaning =
      `The host serves an arch-named binary / dropper — a structural malware-hosting tell — which sets a ${label} floor on its own.`;
  }

  if (!floor) return null;
  return {
    floor,
    bucketLabel: label,
    line: heldBack ? `${meaning} (Held down by: ${heldBack}.)` : meaning,
    heldBack,
  };
}

function buildDecisiveThread(claims: NormalizedClaim[]): DecisiveThread | null {
  const { all, named } = findOtxAttribution(claims);
  // Structural test — a decisive thread means "there is a real campaign thread here",
  // not "we found some tags". If nothing survives as a genuine software / campaign
  // reference, abstain: emitting "treat this as targeted exploitation" off honeypot
  // sensor names or a bare protocol contradicts the untargeted-scanning reframe on the
  // same record. Same principle as the disposition abstention — empty means empty. The
  // coherence invariant in buildIndicatorResponseGuidance enforces this if it regresses.
  if (named.length === 0) return null;
  // Prose names the actual software / campaign — "do you run Cleo / LexiCom?" is a
  // question an analyst answers in thirty seconds. Descriptors still ride along in
  // `attribution` (the chip list) as context, but the sentence stays names-only.
  const line =
    `Tagged ${named.join(", ")} via OTX community pulses — association, not a verdict; it contributed nothing to the score (correct — ` +
    `community attribution at low confidence should never lift a band). But it is the one thread that would change your read: ` +
    `if any of these — ${named.join(", ")} — matches your stack and is internet-facing, treat this as potential targeted exploitation, ` +
    `not indiscriminate scanning. Confirm exposure and patch status before dismissing as noise.`;
  return { attribution: all, named, line };
}

function buildPivots(
  claims: NormalizedClaim[],
  vtNetwork: { asn?: number; asOwner?: string; network?: string } | null
): GuidancePivot[] {
  const pivots: GuidancePivot[] = [];

  const passiveDns = findPassiveDns(claims);
  if (passiveDns.length > 0) {
    const ranked = [...passiveDns].sort((a, b) => {
      const aPivot = isInterestingDnsPivot(a.value) ? 1 : 0;
      const bPivot = isInterestingDnsPivot(b.value) ? 1 : 0;
      return bPivot - aPivot;
    });
    const shown = ranked.slice(0, 4);
    const names = shown
      .map((d) => {
        const when = d.observedAt ? ` (${d.observedAt.slice(0, 10)})` : "";
        const pivot = isInterestingDnsPivot(d.value) ? " — dynamic DNS pivot" : "";
        return `${d.value}${when}${pivot}`;
      })
      .join(", ");
    const more = ranked.length > shown.length ? ` +${ranked.length - shown.length} more` : "";
    const hasDnsPivot = shown.some((d) => isInterestingDnsPivot(d.value));
    pivots.push({
      kind: "passive_dns",
      title: `Pivot passive DNS: ${shown.map((d) => d.value).join(", ")}${more}`,
      detail: hasDnsPivot
        ? `Dynamic-DNS / high-entropy hostname(s) resolved here — ${names}. Check DNS logs for internal resolution and reputation-check the domain before dismissing as noise.`
        : `Domain(s) resolved to this host — ${names}. Check DNS logs for internal resolution and pivot the domain reputation.`,
    });
  }

  if (vtNetwork && (vtNetwork.network || vtNetwork.asn != null)) {
    const range = vtNetwork.network ?? `AS${vtNetwork.asn}`;
    const owner = vtNetwork.asOwner ? ` ${vtNetwork.asOwner}` : "";
    pivots.push({
      kind: "infrastructure",
      title: `Query the range: ${range}${vtNetwork.asn != null ? ` (AS${vtNetwork.asn}${owner})` : ""}`,
      detail:
        `Look for sibling indicators across the range and ASN. Shared hosting — CIDR-level blocking risks collateral ` +
        `on unrelated tenants, so scope enforcement to the single IP unless the range is uniformly hostile.`,
    });
  }

  return pivots;
}

function buildTemporal(verdict: Verdict): GuidanceTemporal | null {
  const t = verdict.temporal;
  if (!t || (!t.firstSeen && !t.lastSeen)) return null;
  const first = t.firstSeen?.slice(0, 10) ?? null;
  const last = t.lastSeen?.slice(0, 10) ?? null;
  let line: string;
  if (t.cleanSupersedesMalicious) {
    line = `Malicious signal is historical — a cleaner read post-dates it${t.maliciousAgeDays != null ? ` (${t.maliciousAgeDays}d stale)` : ""}.`;
  } else if (first && last && first !== last) {
    line = `Observed ${first} → ${last}${t.maliciousAgeDays != null ? ` (last malicious ${t.maliciousAgeDays}d ago)` : ""}.`;
  } else {
    line = `First/last seen ${first ?? last}.`;
  }
  return {
    firstSeen: t.firstSeen ?? null,
    lastSeen: t.lastSeen ?? null,
    maliciousAgeDays: t.maliciousAgeDays,
    cleanSupersedesMalicious: t.cleanSupersedesMalicious,
    line,
  };
}

function buildDisposition(verdict: Verdict): GuidanceDisposition | null {
  const d = verdict.disposition;
  if (!d) return null;
  return { class: d.class, headline: d.headline, drivers: d.drivers };
}

function buildNextSteps(
  verdict: Verdict,
  indicatorValue: string,
  abuse: AbuseIPDBIndicatorContext | null,
  attribution: string[],
  vtNetwork: { asn?: number; asOwner?: string; network?: string } | null,
  analystOutcome: string | null
): IndicatorSuggestedStep[] {
  const steps: IndicatorSuggestedStep[] = [];
  const bucket = bucketFromScore(verdict.score);
  const blocked = abuse?.activityProfile?.disposition === "failed";
  const opportunistic =
    verdict.assembly.massScannerCeiling != null ||
    abuse?.activityProfile?.activities?.some(
      (a) => a.type === "port_scan" || a.type === "credential_bruteforce"
    ) === true;

  // Perimeter / "did anything get through" — THE decision question for a malicious
  // actor whose severity to you is unknown. Leads when the case is blocked/opportunistic.
  const perimeterStep: IndicatorSuggestedStep = {
    id: "investigate-perimeter",
    kind: "investigate",
    title: "Did anything get through? Check your perimeter",
    detail:
      `Search perimeter / proxy / EDR for connections involving ${indicatorValue}. ` +
      `Blocked inbound only → apply a block rule and close. Any allowed inbound → investigate the target host. ` +
      `Any OUTBOUND to this IP → escalate: a callback is a possible beacon, not scanning.`,
  };

  // Enforcement recommendation — block vs monitor from the band + collateral note.
  const action = bucket === "critical" || bucket === "high" ? "block" : bucket === "medium" ? "monitor" : "allow";
  const collateral =
    vtNetwork?.network && (action === "block")
      ? ` Scope to the single IP — ${vtNetwork.network} is shared hosting; avoid CIDR blocking without confirming the whole range is hostile.`
      : "";
  const enforceStep: IndicatorSuggestedStep = {
    id: "enforce-recommendation",
    kind: "enforce",
    title:
      action === "block"
        ? "Block this IP, then set a review date"
        : action === "monitor"
          ? "Monitor and alert on new sessions"
          : "Suppress as noise unless telemetry contradicts",
    detail:
      action === "block"
        ? `${bucketLabel(bucket)} reputation.${collateral} Reputation-based IP blocks go stale — set a 30/60/90-day review so a reassigned address isn't blocked forever.`
        : action === "monitor"
          ? "Alert on sessions and gather internal corroboration before a hard block."
          : "Mass-scanner / low-severity noise — document the allow rationale.",
  };

  if (blocked || opportunistic) {
    steps.push(perimeterStep, enforceStep);
  } else {
    steps.push(enforceStep, perimeterStep);
  }

  // Intelligence-requirement match — the Cleo/LexiCom thread as an action.
  if (attribution.length > 0) {
    steps.push({
      id: "correlate-attribution",
      kind: "correlate",
      title: `Match ${attribution.slice(0, 3).join(", ")} against your stack`,
      detail:
        `Named attribution turns this from noise into a targeting question. Check whether the named software/campaign matches ` +
        `internet-facing assets you run; if so, treat as exploitation and check patch status.`,
    });
  }

  // Detection guidance — behavior, not the disposable IP.
  if (opportunistic || bucket === "high" || bucket === "critical") {
    steps.push({
      id: "validate-detection",
      kind: "validate",
      title: "Write behavior-based detection, not an IP block rule",
      detail:
        "This IP is disposable shared infrastructure — an IP-string rule ages out fast. Prefer detection on the observed " +
        "behavior (scan/brute-force pattern) or the named campaign.",
    });
  }

  // Record your decision — the lowest-friction moment to capture ground truth is
  // right after deciding. Pushed LAST on purpose: it's a wrap-up affordance, not a
  // ranked next-move — it should never float above the perimeter/enforce decision.
  // Persisted on the session via ideSaveAnalystOutcomeAction (malicious / benign /
  // false_positive / inconclusive); on first capture that action also deposits the
  // label into the calibration corpus as an OBSERVED (labelSource="analyst") sample
  // — kept distinct from the oracle-reveal stream (see outcome-ledger/analyst-label).
  steps.push({
    id: "govern-record-outcome",
    kind: "govern",
    title: analystOutcome
      ? `Disposition recorded: ${analystOutcome.replace(/_/g, " ")}`
      : "Record your disposition (malicious / benign / false positive / inconclusive)",
    detail: analystOutcome
      ? "Update it if your conclusion changes — this is the ground-truth signal for calibration."
      : "One click captures what this turned out to be — the cheapest ground truth you'll get, and it never lands unless you decide.",
  });

  // Insertion order IS the ranking — deliberately NOT re-sorted by kind. The
  // conditional lead above (perimeter first when blocked/opportunistic, else
  // enforce first) is the whole point; a kind-sort would clobber it and sink the
  // "did anything get through?" decision question below bookkeeping. Cap at 6.
  return steps.slice(0, 6);
}

/**
 * Flatten guidance into ranked prose lines for the narrative brief (deterministic
 * bullets + LLM tool context). Empty when there is nothing to say — the caller
 * appends nothing rather than a placeholder. The structured object (for the MCP /
 * UI) stays the source of truth; this is a display projection.
 */
export function responseGuidanceToLines(guidance: IndicatorResponseGuidance): string[] {
  const lines: string[] = [];
  if (guidance.severityReframe) lines.push(guidance.severityReframe.line);
  if (guidance.bandBasis) lines.push(guidance.bandBasis.line);
  if (guidance.decisiveThread) lines.push(guidance.decisiveThread.line);
  if (guidance.temporal) lines.push(guidance.temporal.line);
  for (const pivot of guidance.pivots) lines.push(`${pivot.title} — ${pivot.detail}`);
  for (const step of guidance.nextSteps) {
    lines.push(step.detail ? `${step.title}: ${step.detail}` : step.title);
  }
  return lines;
}

/**
 * Compose the response-guidance layer from a finished verdict + enrichment. Pure and
 * read-only — never mutates or re-derives the score. `indicatorType` narrows some
 * heuristics to IPs (perimeter/ASN framing); domain/hash paths fall through cleanly.
 */
export function buildIndicatorResponseGuidance(input: {
  verdict: Verdict;
  enrichment: EnrichmentResult | null;
  indicatorType: IndicatorType;
  indicatorValue: string;
  glanceWhy?: VerdictGlance | null;
  /** Analyst's recorded disposition, if any — surfaced in the record-decision step. */
  analystOutcome?: string | null;
}): IndicatorResponseGuidance {
  const claims = input.enrichment?.claims ?? [];
  const abuse = findAbuseContext(claims);
  const vtNetwork = findVtNetwork(claims);
  const attribution = findOtxAttribution(claims).all;

  const severityReframe = buildSeverityReframe(input.verdict, claims, abuse);
  const decisiveThread = buildDecisiveThread(claims);
  assertReframeThreadCoherence(severityReframe, decisiveThread);

  return {
    guidanceVersion: RESPONSE_GUIDANCE_VERSION,
    severityReframe,
    bandBasis: buildBandBasis(input.verdict, input.glanceWhy ?? null),
    decisiveThread,
    pivots: buildPivots(claims, vtNetwork),
    temporal: buildTemporal(input.verdict),
    disposition: buildDisposition(input.verdict),
    nextSteps: buildNextSteps(
      input.verdict,
      input.indicatorValue,
      abuse,
      attribution,
      vtNetwork,
      input.analystOutcome ?? null
    ),
  };
}

/**
 * Coherence invariant — the two axes of the "targeting" read must not contradict each
 * other in the same payload. `severityReframe.assertsUntargeted` says "opportunistic
 * scanning, not aimed at you"; `decisiveThread` asserts "treat this as potential
 * targeted exploitation". Those coexist ONLY when the thread is anchored to a genuine
 * named campaign / software reference (the conditional "IF you run Cleo" exception to
 * the default indiscriminate read). A thread with NO genuine anchor making an
 * untargeted record read as targeted is the exact self-contradiction the honeypot
 * record produced — structurally impossible after the abstention above, so this fails
 * loudly rather than emitting both if a future change reintroduces it. Structural
 * (checks `named`), not prose string-matching, so it survives wording edits and guards
 * the next field added here too.
 */
export function assertReframeThreadCoherence(
  reframe: SeverityReframe | null,
  thread: DecisiveThread | null
): void {
  if (reframe?.assertsUntargeted && thread && thread.named.length === 0) {
    throw new Error(
      "response-guidance coherence violation: severityReframe asserts untargeted scanning " +
        "while decisiveThread asserts targeted exploitation with no genuine named campaign " +
        `anchor (chips: ${thread.attribution.join(", ") || "none"}). A decisive thread must be ` +
        "anchored to a real software/campaign reference or must not fire."
    );
  }
}
