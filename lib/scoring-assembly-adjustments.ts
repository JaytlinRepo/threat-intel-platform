// Layer 3 assembly helpers — the ceiling / floor / dampener adjustments that run
// after the base score + evidence delta are combined in assembleVerdict. Each
// helper is a pure step in that pipeline: it reads the running `raw` score (and
// whatever upstream flags it needs) and returns the adjusted value plus the
// assembly-breakdown field the UI shows for that step.

import type { ScoringParams } from "./scoring-params";
import {
  assessBenignConsensus,
  BENIGN_CONSENSUS_CEILING,
  CURATED_FEED_RELIABILITY,
} from "./scoring-benign-consensus";
import { isMalwareDropperUrl, MALWARE_DROPPER_URL_FLOOR } from "./scoring-url-heuristics";
import { isExternallyUnobservableForScoring } from "./ip-classification";
import {
  indicatorHost,
  knownInfrastructure,
  specialUseName,
} from "./special-use-classification";
import { hasHashCriticalConsensus } from "./scoring-hash";
import { abuseipdbFailedBlockedBruteforce, abuseipdbFailedBlockedMidImpact } from "./scoring-ip";
import {
  classifyAbuseIPDBActivityFromReportClaims,
  hasSevereBlockedActivity,
  isFailedLowImpactActivity,
  isFailedMidImpactActivity,
} from "./connectors/abuseipdb-activity";
import type { Evidence, Indicator, Source } from "./types";

/** Local alias — avoid importing ScoringScope from scoring.ts (circular). */
type ScoringScope = "full" | "external";

export const SCORE_FLOOR_MEDIUM = 200;
export const SCORE_FLOOR_HIGH = 500;
export const SCORE_FLOOR_CRITICAL = 800;

/** A supporting `malware_association` from a source at least this reliable is a
 *  curated threat-feed attribution (abuse.ch/ThreatFox 0.72, Mandiant, MISP, RF),
 *  not a crowd pulse — credible enough to floor the verdict below. Mirrors the
 *  same-named constant in scoring.ts (used there for corroboration, here for
 *  flooring). */
const CURATED_MALWARE_ATTRIBUTION_RELIABILITY = CURATED_FEED_RELIABILITY;

/** Confidence a curated malware/C2 attribution must carry to floor the verdict
 *  (not merely corroborate). Deliberately high — a single imperfect feed
 *  (reliability ~0.72) is wrong often enough that only a near-certain attribution
 *  should force a band. ThreatFox "confidence 100%" → 1.0; a 75% guess stays
 *  corroboration only. */
const AUTHORITATIVE_ATTRIBUTION_CONFIDENCE = 0.9;
/** Source ids whose supporting claim is a hard, single-source malicious verdict
 *  (not crowd reputation) — the list browsers block on / a curated phishing feed. */
const HARD_VERDICT_SOURCE_IDS = new Set(["src_google_safe_browsing", "src_openphish"]);

/** Reserved / documentation / test hostnames (RFC 2606 & 6761) are non-routable
 *  and can't be real infrastructure, so an authoritative-verdict floor must never
 *  apply to them (e.g. Google's malware.testing.google.test probe URL). */
function isReservedOrTestHost(indicator: Indicator): boolean {
  if (indicator.type !== "domain" && indicator.type !== "url") return false;
  const host = indicatorHost(indicator.type, indicator.value);
  return host != null && specialUseName(host);
}

/** The highest band an authoritative single-source verdict should floor the score
 *  to, or null if no such verdict is present. Curated malware/C2 attribution and
 *  Google Safe Browsing → high; a phishing verdict (OpenPhish / GSB social
 *  engineering) → medium. */
function authoritativeVerdictFloorLevel(
  evidence: Evidence[],
  sources: Record<string, Source>
): number | null {
  let floor = 0;
  for (const ev of evidence) {
    if (ev.signal !== "supporting") continue;
    const summary = ev.claimValue.toLowerCase();

    // Curated, high-confidence malware / active-C2 attribution (ThreatFox, MISP…).
    if (
      ev.claimType === "malware_association" &&
      (sources[ev.sourceId]?.reliability ?? 0) >= CURATED_MALWARE_ATTRIBUTION_RELIABILITY &&
      ev.sourceConfidence >= AUTHORITATIVE_ATTRIBUTION_CONFIDENCE
    ) {
      floor = Math.max(floor, SCORE_FLOOR_HIGH);
      continue;
    }

    if (HARD_VERDICT_SOURCE_IDS.has(ev.sourceId)) {
      // GSB malware / unwanted software → high; phishing (either source) → medium.
      const phishingOnly =
        /phish|social engineering/.test(summary) && !/malware|unwanted/.test(summary);
      floor = Math.max(floor, phishingOnly ? SCORE_FLOOR_MEDIUM : SCORE_FLOOR_HIGH);
    }
  }
  return floor > 0 ? floor : null;
}

// Mass-scanner ceiling is a community-relevance signal, so it applies in both
// scopes. The tenant override (internal telemetry can lift the cap) only makes
// sense in "full" scope — community scoring never sees tenant signal.
export function applyMassScannerCeiling(input: {
  raw: number;
  indicator: Indicator;
  tenantThreat: boolean;
  params: ScoringParams;
}): { raw: number; massScannerCeiling: number | null } {
  let raw = input.raw;
  let massScannerCeiling: number | null = null;
  if (input.indicator.isMassScanner && !input.tenantThreat && raw > input.params.massScannerCeiling) {
    massScannerCeiling = raw;
    raw = input.params.massScannerCeiling;
  }
  return { raw, massScannerCeiling };
}

// Role 2 — known-infrastructure ceiling. Public resolvers (1.1.1.1, dns.google),
// DNS root / NTP time hosts, and OS captive-portal check hosts are shared critical
// infra: external "malicious" pulls on them are almost always reputation noise /
// community chatter that swept the shared address in, not a real verdict on the
// infra. Mirror the mass-scanner ceiling: cap the score into the low band and treat
// completeness as full (the identity of the infra IS the decisive fact, so confidence
// reads high — a resolver shouldn't show a scary score with a shrug). NOT a benign
// verdict: a HARD curated malware/C2 attribution (sourceConfidence ≥ 0.9) or an
// authoritative verdict (GSB/OpenPhish) lifts the cap via
// authoritativeVerdictFloorLevel — soft curated malware_association (reliability
// ≥ 0.7, any confidence) must NOT lift, or a weak ThreatFox FP on 1.1.1.1 would
// bypass the ceiling. Tenant telemetry overrides it — same as the mass-scanner
// ceiling. Only SOFT external chatter is capped.
export function applyKnownInfraCeiling(input: {
  raw: number;
  completeness: number;
  indicator: Indicator;
  tenantThreat: boolean;
  scoringEvidence: Evidence[];
  sources: Record<string, Source>;
  params: ScoringParams;
}): { raw: number; completeness: number; knownInfraCeiling: number | null } {
  let raw = input.raw;
  let completeness = input.completeness;
  const isKnownInfrastructure =
    knownInfrastructure(input.indicator.type, input.indicator.value) !== null;
  let knownInfraCeiling: number | null = null;
  if (
    isKnownInfrastructure &&
    !input.tenantThreat &&
    authoritativeVerdictFloorLevel(input.scoringEvidence, input.sources) === null &&
    raw > input.params.knownInfraCeiling
  ) {
    knownInfraCeiling = raw;
    raw = input.params.knownInfraCeiling;
    completeness = 1;
  }
  return { raw, completeness, knownInfraCeiling };
}

// A Tor exit node advertises itself as such via the Tor Project bulk exit list
// (corpus_membership claim) and vendors that flag it (AbuseIPDB `isTor` → network
// telemetry "Tor exit"; Shodan "Tor Project"). Detect from the evidence claim text
// so the check is source-agnostic — any of these markers is a reliable Tor-exit
// signal. Deliberately conservative: only true when a *positive* Tor marker is
// present — "Not present in Tor Project exit list…" must NOT match.
const TOR_EXIT_POSITIVE_MARKER = /\bTor exit\b|\bPresent in Tor Project exit list\b/i;

function isTorExitIndicator(evidence: Evidence[]): boolean {
  return evidence.some((ev) => TOR_EXIT_POSITIVE_MARKER.test(ev.claimValue));
}

// Tor-exit ceiling. A Tor exit is shared, dual-use infrastructure: the same node
// relays privacy-seeking users and attack traffic, so a maxed critical score
// (dedicated malicious infra) overstates it when the malicious signal is only
// reputation/abuse chatter. Cap into the HIGH band — a heavily-abused exit is
// still serious — but keep the maxed critical band for confirmed dedicated infra.
// Independent of disposition (a blocked-brute-force Tor exit and a busy web-attack
// one both cap the same). Lifted, like the known-infra ceiling, by a HARD verdict
// (curated malware/C2 ≥0.9, GSB, OpenPhish → authoritativeVerdictFloorLevel) or by
// tenant telemetry — a confirmed-C2 Tor exit (e.g. APT29 relay) keeps its full
// score. Soft attribution (a weak ThreatFox/OTX FP) must NOT lift it, same as
// known-infra, or a single low-confidence pull would bypass the cap.
export function applyTorExitCeiling(input: {
  raw: number;
  indicator: Indicator;
  tenantThreat: boolean;
  scoringEvidence: Evidence[];
  sources: Record<string, Source>;
  params: ScoringParams;
}): { raw: number; torExitCeiling: number | null } {
  let raw = input.raw;
  let torExitCeiling: number | null = null;
  if (
    input.indicator.type === "ip" &&
    !input.tenantThreat &&
    isTorExitIndicator(input.scoringEvidence) &&
    authoritativeVerdictFloorLevel(input.scoringEvidence, input.sources) === null &&
    raw > input.params.torExitCeiling
  ) {
    torExitCeiling = raw;
    raw = input.params.torExitCeiling;
  }
  return { raw, torExitCeiling };
}

// Benign-consensus ceiling — when detection-grade sources say clean and the
// only malicious pull is soft attribution/community noise, the score collapses
// to a benign floor. Determined from evidence (not an allowlist); tenant
// telemetry overrides it via `tenantThreat`, same as the mass-scanner ceiling.
export function applyBenignConsensusAdjustments(input: {
  raw: number;
  completeness: number;
  scoringEvidence: Evidence[];
  sources: Record<string, Source>;
  tenantThreat: boolean;
  indicatorType: Indicator["type"];
}): {
  raw: number;
  completeness: number;
  benignConsensusCeiling: number | null;
  cleanConsensusCertainty: boolean;
} {
  let raw = input.raw;
  let completeness = input.completeness;
  let benignConsensusCeiling: number | null = null;
  let cleanConsensusCertainty = false;
  const benignConsensus = assessBenignConsensus(input.scoringEvidence, input.sources, {
    tenantThreat: input.tenantThreat,
    indicatorType: input.indicatorType,
  });
  if (benignConsensus.noiseDominated) {
    // A clean detection-grade consensus is a CONFIDENT benign verdict, not thin
    // data — the decisive evidence is present. Treat completeness as full so
    // confidence reads high (like a private/reserved IP), even though the soft
    // noise is sparse. Score still collapses to the benign floor.
    completeness = 1;
    if (raw > BENIGN_CONSENSUS_CEILING) {
      benignConsensusCeiling = raw;
      raw = BENIGN_CONSENSUS_CEILING;
    }
  } else if (benignConsensus.dominantCleanConsensus) {
    // Overwhelming clean AV majority (e.g. 89-of-91 vendors "not bad") with only a
    // sub-threshold minority flag. Those 89 vendors are decisive about the true
    // state, so confidence should read high — but a real minority still flags it,
    // so we do NOT floor the score. Confidence only: full completeness + exempt the
    // per-bucket model cap (see computeScoreConfidence). Score is left untouched.
    cleanConsensusCertainty = true;
    completeness = 1;
  }
  return { raw, completeness, benignConsensusCeiling, cleanConsensusCertainty };
}

// Structural malware-dropper URL floor — a raw-IP host serving an arch-named
// binary / dropper script is unambiguous malware distribution, so it lands in
// "high" even before vendor corroboration (catches VT-lagging fresh droppers).
export function applyDropperUrlFloor(input: {
  raw: number;
  indicator: Indicator;
}): { raw: number; dropperUrlFloor: number | null } {
  let raw = input.raw;
  let dropperUrlFloor: number | null = null;
  if (
    input.indicator.type === "url" &&
    isMalwareDropperUrl(input.indicator.value) &&
    raw < MALWARE_DROPPER_URL_FLOOR
  ) {
    dropperUrlFloor = raw;
    raw = MALWARE_DROPPER_URL_FLOOR;
  }
  return { raw, dropperUrlFloor };
}

// Authoritative-verdict floor — a hard malicious determination (near-certain
// curated malware/C2 attribution, Google Safe Browsing, OpenPhish) that is
// CORROBORATED (≥2 independent malicious stances) shouldn't sit below its band
// just because the consensus math stopped short of the floor. Corroboration is
// required because a lone imperfect feed produces false positives (see the
// synthetic-outcomes calibration corpus). Gated further so benign wins where it
// should: skip when a benign ceiling already applied (benign-consensus OR a
// confirmed mass scanner), on a reserved/test host, and on any contradiction.
export function applyAuthoritativeFloors(input: {
  raw: number;
  indicator: Indicator;
  scoringEvidence: Evidence[];
  sources: Record<string, Source>;
  maliciousStances: number;
  contradictingStances: number;
  benignConsensusCeiling: number | null;
  /** When true, mass-scanner classification applies — never raise via authoritative floor. */
  isMassScannerNoise: boolean;
}): { raw: number; authoritativeVerdictFloor: number | null } {
  let raw = input.raw;
  let authoritativeVerdictFloor: number | null = null;
  if (
    input.maliciousStances >= 2 &&
    input.benignConsensusCeiling === null &&
    !input.isMassScannerNoise &&
    input.contradictingStances === 0 &&
    !isReservedOrTestHost(input.indicator) &&
    // Role 1: a non-routable / reserved IP can't be real external infra, so an
    // authoritative external verdict on it is misattribution — never floor it.
    !(input.indicator.type === "ip" && isExternallyUnobservableForScoring(input.indicator.value))
  ) {
    const floorLevel = authoritativeVerdictFloorLevel(input.scoringEvidence, input.sources);
    if (floorLevel !== null && raw < floorLevel) {
      authoritativeVerdictFloor = raw;
      raw = floorLevel;
    }
  }
  return { raw, authoritativeVerdictFloor };
}

// Hash critical floor — a file hash with a MEANINGFUL malicious AV consensus
// (≥3 flagging engines AND ≥8% of the panel — see meaningfulHashDetection) is the
// malicious artifact itself, not shared infra: there's no benign explanation the
// way a busy IP/domain has. So it should land in "critical", never merely "high",
// regardless of how the consensus math lands. The bar is "meaningful" (a benign
// file rarely clears both), not a full-panel majority. Gated like the
// authoritative floor: skip when a benign ceiling applied or any source
// contradicts (e.g. an NSRL known-good row), so benign still wins.
export function applyHashCriticalFloor(input: {
  raw: number;
  indicator: Indicator;
  scoringEvidence: Evidence[];
  scope: ScoringScope;
  contradictingStances: number;
  benignConsensusCeiling: number | null;
}): { raw: number; hashCriticalFloor: number | null } {
  let raw = input.raw;
  let hashCriticalFloor: number | null = null;
  if (
    input.benignConsensusCeiling === null &&
    input.contradictingStances === 0 &&
    raw < SCORE_FLOOR_CRITICAL &&
    hasHashCriticalConsensus(input.indicator.type, input.scoringEvidence, input.scope)
  ) {
    hashCriticalFloor = raw;
    raw = SCORE_FLOOR_CRITICAL;
  }
  return { raw, hashCriticalFloor };
}

// Failed-disposition dampener — the AbuseIPDB report comments identify the
// reported activity as brute-force / scanning that is being blocked/failing
// (no success markers), and no worse activity class is present (a failed
// exploit / C2 / web-app attempt is excluded by abuseipdbFailedBlockedBruteforce).
// Such an IP is still malicious infra, but blocked low-impact activity should
// not read as critical, so we SCALE the severity down (never a hard cap).
// Gated hard: skip when any malicious floor fired (authoritative/hash-critical),
// when a CURATED malware/C2 attribution names this IP as real malware infra, when
// a benign/mass-scanner ceiling already applied, or under internal tenant threat.
// Gate on curatedMalwareAttribution (not the broader attributeCorroboration):
// an OTX honeypot brute-force pulse names the SAME low-impact activity (ATT&CK
// T1110/T1595, "#LowFi:BRUTE") and must not veto the dampener — only a trusted-
// feed malware_association should. abuseipdbFailedBlockedBruteforce already
// excludes any high-impact activity label in the AbuseIPDB claim itself.
//
// The primary trigger reads the disposition phrase the connector stamps into the
// AbuseIPDB reputation claim. Legacy enrichments whose reputation claim predates
// phrase-stamping still show "failed brute-force" in the UI panel (which re-derives
// from report rows) while the stamped-phrase path never fires — a scorer/display
// drift. The fallback re-derives the same profile from the persisted "AbuseIPDB
// report:" claims (human_analyst_assertion evidence) exactly as the panel does, so
// both agree. Only fires when no floor/ceiling/curated attribution intervenes (same
// hard gate as the stamped-phrase path).
export function applyFailedDispositionDampener(input: {
  raw: number;
  indicator: Indicator;
  scope: ScoringScope;
  scoringEvidence: Evidence[];
  /** Active AbuseIPDB report claim values (human_analyst_assertion), already
   *  filtered by the caller via selectActiveEvidence — keeps this module free of
   *  a circular import on scoring.ts. */
  abuseipdbReportClaims: string[];
  tenantThreat: boolean;
  curatedMalwareAttribution: boolean;
  authoritativeVerdictFloor: number | null;
  hashCriticalFloor: number | null;
  benignConsensusCeiling: number | null;
  /** Mass-scanner noise — failed-disposition dampener must not fight the ceiling. */
  isMassScannerNoise: boolean;
  params: ScoringParams;
}): { raw: number; dispositionDampener: number | null } {
  let raw = input.raw;
  // Live report profile wins over a stale stamped reputation summary: if reports
  // show a severe vector (DoS / C2 / spam / proxy), never dampen — even when the
  // reputation claim text still reads as low/mid blocked activity.
  const reportProfile = classifyAbuseIPDBActivityFromReportClaims(input.abuseipdbReportClaims);
  const severeBlockedVeto =
    reportProfile !== null && hasSevereBlockedActivity(reportProfile);
  const stampedFailedDisposition =
    !severeBlockedVeto &&
    input.scoringEvidence.some(
      (ev) =>
        ev.signal === "supporting" &&
        ev.claimType === "reputation_assertion" &&
        abuseipdbFailedBlockedBruteforce(ev.claimValue)
    );
  const derivedFailedDisposition =
    !severeBlockedVeto &&
    !stampedFailedDisposition &&
    reportProfile !== null &&
    isFailedLowImpactActivity(reportProfile);
  const lowImpactFailed = stampedFailedDisposition || derivedFailedDisposition;
  // MID tier only matters when the low-impact tier didn't already fire (they're
  // mutually exclusive by construction, but derived-vs-stamped could disagree).
  const stampedFailedMid =
    !severeBlockedVeto &&
    !lowImpactFailed &&
    input.scoringEvidence.some(
      (ev) =>
        ev.signal === "supporting" &&
        ev.claimType === "reputation_assertion" &&
        abuseipdbFailedBlockedMidImpact(ev.claimValue)
    );
  const derivedFailedMid =
    !severeBlockedVeto &&
    !lowImpactFailed &&
    !stampedFailedMid &&
    reportProfile !== null &&
    isFailedMidImpactActivity(reportProfile);
  const midImpactFailed = stampedFailedMid || derivedFailedMid;
  let dispositionDampener: number | null = null;
  if (
    input.indicator.type === "ip" &&
    input.scope === "external" &&
    !input.tenantThreat &&
    !input.curatedMalwareAttribution &&
    input.authoritativeVerdictFloor === null &&
    input.hashCriticalFloor === null &&
    input.benignConsensusCeiling === null &&
    !input.isMassScannerNoise &&
    (lowImpactFailed || midImpactFailed)
  ) {
    const multiplier = lowImpactFailed
      ? input.params.dispositionFailedMultiplier
      : input.params.dispositionFailedMidMultiplier;
    const floor = lowImpactFailed
      ? input.params.dispositionFailedFloor
      : input.params.dispositionFailedMidFloor;
    const damped = Math.max(floor, raw * multiplier);
    if (damped < raw) {
      dispositionDampener = raw;
      raw = damped;
    }
  }
  return { raw, dispositionDampener };
}
