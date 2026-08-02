// Indicator response guidance — composes the "what does this mean for me, and what
// do I do" analyst layer from signals the engine ALREADY computed but previously
// dropped before the analyst/agent could see them. Pure and read-only: it derives
// from a finished Verdict + EnrichmentResult and NEVER changes the score. Every
// field is structurally conditional — absent when the evidence for it is absent, so
// this narrows rather than dumps.
//
// Maps to the five "genuine gaps" on shared-infra IPs like 176.123.5.126:
//   severityReframe  — separates "malicious actor" from "operational severity to you"
//   floorHonesty     — admits when the band was SET BY A FLOOR (by rule), not composed
//   decisiveThread   — surfaces OTX campaign attribution as a score-neutral prompt (#5)
//   pivots           — passive-DNS + ASN/CIDR scope pivots (#6)
//   temporal         — first/last-seen lifecycle (#7)
//   disposition      — compromise/exploited-host axis (#8)
//   nextSteps        — perimeter question, enforcement, detection guidance (#9)

import type { AbuseIPDBIndicatorContext } from "@/lib/connectors/abuseipdb-types";
import type { EnrichmentResult } from "@/lib/enrichment/types";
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
export const RESPONSE_GUIDANCE_VERSION = "rg-1.1.0";

/** Two-dimensional read: "is it malicious" is orthogonal to "does it matter to you". */
export interface SeverityReframe {
  /** The actor read from the severity bucket. */
  actor: "malicious" | "suspicious" | "clean_leaning";
  /** Ranked, deduped qualifiers on operational severity (blocked / opportunistic / no-compromise). */
  operationalSeverity: string[];
  /** The EVIDENCE for "scanned everyone vs targeted you": reporter + distinct-country breadth. */
  targetingBreadth: string | null;
  /** Composed one-line reframe. */
  line: string;
}

/** Populated ONLY when a scoring floor set the band by rule (not evidence composition). */
export interface FloorHonesty {
  /** Which floor fired. */
  floor:
    | "ip_reputation_high"
    | "ip_corroborated_medium"
    | "authoritative_verdict"
    | "malicious_evidence"
    | "dropper_url";
  bucketLabel: string;
  /** What the floor MEANS — plain statement that the band is pinned by rule. */
  line: string;
  /** What held the score down, if anything (from glance-why). */
  heldBack: string | null;
}

/** Score-neutral campaign attribution — the one thread that could change the read. */
export interface DecisiveThread {
  /** Named malware families / adversaries / ATT&CK from OTX community pulses. */
  attribution: string[];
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
  floorHonesty: FloorHonesty | null;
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

/** Parse OTX threat attribution out of the "OTX: malware: … · adversary: … · ATT&CK: …"
 *  claim summary. Never invents — only reads segments OTX actually stamped. */
function findOtxAttribution(claims: NormalizedClaim[]): string[] {
  const out = new Set<string>();
  for (const claim of claims) {
    const summary = claim.claimSummary ?? "";
    if (!/^OTX:/i.test(summary)) continue;
    const malware = summary.match(/malware:\s*([^·]+)/i);
    if (malware) malware[1].split(",").forEach((s: string) => out.add(s.trim()));
    const adversary = summary.match(/adversary:\s*([^·]+)/i);
    if (adversary) adversary[1].split(",").forEach((s: string) => out.add(`actor ${s.trim()}`));
    const attack = summary.match(/ATT&CK:\s*([^·]+)/i);
    if (attack) attack[1].split(",").forEach((s: string) => out.add(`ATT&CK ${s.trim()}`));
  }
  return [...out].filter(Boolean);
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
    if (reporters && reporters > 1) {
      targetingBreadth =
        countries > 1
          ? `${reporters} reporters across ${countries} countries — reported broadly, not just by you`
          : `${reporters} reporters`;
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

  return { actor, operationalSeverity: qualifiers, targetingBreadth, line };
}

function buildFloorHonesty(
  verdict: Verdict,
  glanceWhy: VerdictGlance | null
): FloorHonesty | null {
  const a = verdict.assembly;
  const label = bucketLabel(bucketFromScore(verdict.score));
  const heldBack = glanceWhy?.heldBack?.phrase ?? null;

  let floor: FloorHonesty["floor"] | null = null;
  let meaning = "";

  if (a.ipReputationFloor != null) {
    floor = "ip_reputation_high";
    const dims = a.ipReputationFloorDimensions ?? 3;
    meaning =
      `This score is pinned at ${label} by rule, not composed from evidence math: ${dims} independent reputation sources ` +
      `(AbuseIPDB abuse confidence, a VirusTotal multi-engine detection, and a GreyNoise malicious classification) agreed, ` +
      `which triggers the IP reputation floor. Agreement here is about reputation/noise — it does not by itself mean targeted or high-impact.`;
  } else if (a.ipCorroboratedFloor != null) {
    floor = "ip_corroborated_medium";
    meaning =
      `This score is pinned at ${label} ("investigate") by rule: corroborating reputation sources cleared the medium floor. ` +
      `The band is set by the floor, not by the summed evidence — read it as "worth a look", not a composed high-confidence verdict.`;
  } else if (a.authoritativeVerdictFloor != null) {
    floor = "authoritative_verdict";
    meaning =
      `This score is floored at ${label} because a single authoritative source (curated malware/C2 attribution, Google Safe Browsing, ` +
      `or OpenPhish) named this indicator. One hard determination sets the band even without a second corroborating stance.`;
  } else if (a.maliciousEvidenceFloor != null) {
    floor = "malicious_evidence";
    const corr = a.maliciousFloorCorroborators ?? 1;
    meaning =
      `This score is floored at ${label} by first-party malicious evidence (${corr === 2 ? "two agreeing dimensions" : "a single dimension"}: ` +
      `VT AV consensus and/or a malicious sandbox detonation). The band is set by the number of independent such dimensions, not free composition.`;
  } else if (a.dropperUrlFloor != null) {
    floor = "dropper_url";
    meaning =
      `This score is floored at ${label} because the host serves an arch-named binary / dropper — a structural malware-hosting tell that sets the band.`;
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
  const attribution = findOtxAttribution(claims);
  if (attribution.length === 0) return null;
  const named = attribution.join(", ");
  const line =
    `Tagged ${named} via OTX community pulses — association, not a verdict; it contributed nothing to the score (correct — ` +
    `community attribution at low confidence should never lift a band). But it is the one thread that would change your read: ` +
    `if any named software or campaign here matches your stack and is internet-facing, treat this as potential targeted exploitation, ` +
    `not indiscriminate scanning. Confirm exposure and patch status before dismissing as noise.`;
  return { attribution, line };
}

function buildPivots(
  claims: NormalizedClaim[],
  vtNetwork: { asn?: number; asOwner?: string; network?: string } | null
): GuidancePivot[] {
  const pivots: GuidancePivot[] = [];

  const passiveDns = findPassiveDns(claims);
  if (passiveDns.length > 0) {
    const shown = passiveDns.slice(0, 4);
    const names = shown
      .map((d) => (d.observedAt ? `${d.value} (${d.observedAt.slice(0, 10)})` : d.value))
      .join(", ");
    const more = passiveDns.length > shown.length ? ` +${passiveDns.length - shown.length} more` : "";
    pivots.push({
      kind: "passive_dns",
      title: `Pivot passive DNS: ${shown.map((d) => d.value).join(", ")}${more}`,
      detail: `Domain(s) resolved to this host — ${names}. Check DNS logs for internal resolution and pivot the domain reputation.`,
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
  if (guidance.floorHonesty) lines.push(guidance.floorHonesty.line);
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
  const attribution = findOtxAttribution(claims);

  return {
    guidanceVersion: RESPONSE_GUIDANCE_VERSION,
    severityReframe: buildSeverityReframe(input.verdict, claims, abuse),
    floorHonesty: buildFloorHonesty(input.verdict, input.glanceWhy ?? null),
    decisiveThread: buildDecisiveThread(claims),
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
