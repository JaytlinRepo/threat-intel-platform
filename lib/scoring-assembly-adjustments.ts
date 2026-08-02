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
import {
  dominantHashDetection,
  HASH_STRONG_MIN_RATIO,
  hasMeaningfulHashDetection,
  hasStrongHashDetection,
  isHashIndicatorType,
} from "./scoring-hash";
import { detonationEvidenceGrade } from "./scoring-detonation";
import { abuseipdbFailedBlockedBruteforce, abuseipdbFailedBlockedMidImpact } from "./scoring-ip";
import { parseVtAnalysisStatsFromClaim, resolveVtReputationSignal } from "./vt-reputation";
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

/** Ceiling of the lone-strong-consensus ramp. A single AV-consensus dimension is a
 *  real but single-source assertion, so it stays inside the HIGH band [500, 800):
 *  parity says only a SECOND independent dimension reaches critical (800). This
 *  ceiling is set below 800 with headroom so a heavy lone consensus reads near the
 *  top of HIGH without ever tipping the bucket. */
const LONE_STRONG_AV_CEILING = 750;

/** Map a lone strong AV-consensus detection ratio to a score within the HIGH band.
 *  500 at the strong-band floor (15%), climbing linearly to LONE_STRONG_AV_CEILING
 *  at a fully-flagged panel (100%). This resolves the flatness defect: before, every
 *  strong lone consensus from 15% to 100% floored to a flat 500; now the score
 *  tracks the strength of the consensus while preserving the parity ceiling. */
function rampLoneStrongAv(ratio: number): number {
  const span = 1 - HASH_STRONG_MIN_RATIO;
  const t = Math.max(0, Math.min(1, (ratio - HASH_STRONG_MIN_RATIO) / span));
  return Math.round(SCORE_FLOOR_HIGH + (LONE_STRONG_AV_CEILING - SCORE_FLOOR_HIGH) * t);
}

// ── Within-band resolution (kills round-number clumping at floors/ceilings) ──
// A floor or ceiling that fires must move the score INTO its band without
// flattening every qualifying indicator onto the exact edge constant. Snapping to
// the bare constant — every corroborated IP → exactly 500, every known-infra host
// → exactly 150 — discards the additive ordering the evidence carried and produces
// the tell-tale round-number clumping. Instead we carry the pre-adjustment raw as a
// small deterministic offset INSIDE the band, bounded so it can NEVER cross into
// the neighbouring band: band membership, and therefore every calibration-corpus
// band assertion, is preserved by construction. This generalises rampLoneStrongAv
// (which already did exactly this for the lone-strong-AV hash floor) to every
// floor and ceiling. The offset is a fraction of the band, never a fixed step, so
// it stays reproducible (a pure function of the pre-adjustment raw) and bounded.
const BAND_RESOLUTION_HEADROOM = 60;
const BAND_UPPER_EDGES = [SCORE_FLOOR_MEDIUM, SCORE_FLOOR_HIGH, SCORE_FLOOR_CRITICAL, 1000];
const BAND_LOWER_EDGES = [0, SCORE_FLOOR_MEDIUM, SCORE_FLOOR_HIGH, SCORE_FLOOR_CRITICAL];

function clamp01(x: number): number {
  return Math.max(0, Math.min(1, x));
}

/** Exclusive upper edge of the band a floor at `score` lifts into (200→500, 500→800). */
function bandEdgeAbove(score: number): number {
  for (const edge of BAND_UPPER_EDGES) if (edge > score) return edge;
  return 1000;
}

/** Inclusive lower edge of the band a ceiling at `score` caps into (350→200, 150→0). */
function bandEdgeBelow(score: number): number {
  let base = 0;
  for (const edge of BAND_LOWER_EDGES) if (edge <= score) base = edge;
  return base;
}

/** Lift `rawBelow` (the discarded sub-floor additive signal) to a score inside the
 *  floor's band: at the floor edge when the evidence was weak, up to floor+headroom
 *  when it was nearly enough on its own. Never reaches the next band. */
function floorWithResolution(rawBelow: number, floorScore: number): number {
  if (floorScore >= 1000) return floorScore;
  const headroom = Math.min(BAND_RESOLUTION_HEADROOM, (bandEdgeAbove(floorScore) - floorScore) * 0.5);
  const t = floorScore <= 0 ? 0 : clamp01(rawBelow / floorScore);
  return Math.round(floorScore + headroom * t);
}

/** Cap `rawAbove` (which exceeded the ceiling) to a score inside the ceiling's band:
 *  at the ceiling edge when the excess was large (noisier ⇒ nearer the cap), down to
 *  ceiling−headroom when it was barely over. Never drops below the band. */
function ceilingWithResolution(rawAbove: number, ceilingScore: number): number {
  const headroom = Math.min(BAND_RESOLUTION_HEADROOM, (ceilingScore - bandEdgeBelow(ceilingScore)) * 0.5);
  if (headroom <= 0) return ceilingScore;
  const excess = Math.max(0, rawAbove - ceilingScore);
  const t = ceilingScore <= 0 ? 0 : clamp01(excess / ceilingScore);
  return Math.round(ceilingScore - headroom * (1 - t));
}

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
    raw = ceilingWithResolution(raw, input.params.massScannerCeiling);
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
    raw = ceilingWithResolution(raw, input.params.knownInfraCeiling);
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

export function isTorExitIndicator(evidence: Evidence[]): boolean {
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
    raw = ceilingWithResolution(raw, input.params.torExitCeiling);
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
    // so we do NOT floor the score. This raises CONFIDENCE only, never completeness:
    // agreement among the sources we have is a different quantity from coverage of
    // the sources we'd want. One dimension (VT) agreeing with itself, however many
    // engines fire, is not comprehensive coverage — so completeness stays at its
    // honest value and cleanConsensusCertainty carries the confidence boost
    // downstream (tight band + no low-confidence flag + exempt the per-bucket model
    // cap; see computeScoreConfidence / uncertaintyWithCompleteness). Reporting
    // completeness=1 here overstated coverage and let a user muting the dissenting
    // source manufacture a "certain" verdict on thinner evidence. Score is untouched.
    cleanConsensusCertainty = true;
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
    raw = floorWithResolution(raw, MALWARE_DROPPER_URL_FLOOR);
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
      raw = floorWithResolution(raw, floorLevel);
    }
  }
  return { raw, authoritativeVerdictFloor };
}

// Unified composable malicious-evidence floor — the single hash floor that
// replaces the old flat hash vendor-consensus bonus, the hash-critical floor, and
// the standalone detonation floor. It treats the two kinds of first-party
// malicious hash evidence as PARITY dimensions:
//   • av_consensus — a MEANINGFUL VirusTotal detection (≥3 engines AND ≥8% of the
//     panel, per meaningfulHashDetection). Thin/heuristic VT does NOT qualify.
//   • detonation   — a MALICIOUS sandbox detonation with observed behavior or an
//     extracted C2 config (detonationEvidenceGrade). Evasion-only runs do NOT
//     qualify — they observed nothing, so they corroborate nothing.
//
// The floor is COMPOSED from the number of INDEPENDENT corroborating dimensions,
// not from a flat per-mechanism step:
//   • 1 independent malicious dimension  → HIGH     (500)
//   • 2 independent malicious dimensions → CRITICAL (800)
//   • formula: min(SCORE_MAX, SCORE_FLOOR_HIGH + 300·(corroborators−1))
//   • a suspicious-only detonation (no confirmed-malicious dimension) → MEDIUM (200)
//   • EXCEPTION (band-split): a LONE av_consensus dimension that is only MARGINAL
//     (meaningful ≥8% but not strong ≥15%) → MEDIUM (200), i.e. investigate not
//     actionable. Measured empty-band finding; see loneMarginalAv below. A lone
//     STRONG (≥15%) consensus, and any 2-dimension case, are unaffected.
//
// Parity is the whole point (the flagged inversion): a lone VT consensus and a
// lone malicious detonation BOTH reach exactly HIGH and no further — reaching
// CRITICAL requires two INDEPENDENT kinds of evidence agreeing, so no single
// mechanism can flat-step a hash to critical on its own. Gated exactly like the
// floors it replaces: hash type, external scope, no benign ceiling, no
// contradicting stance (an NSRL known-good row keeps a clean file safe).
//
// Returns the corroborator count so confidence can be COUPLED to it downstream —
// a single-dimension floor is a real but single-source assertion and must not read
// as near-certain (see computeScoreConfidence).
export function applyMaliciousEvidenceFloor(input: {
  raw: number;
  indicator: Indicator;
  scoringEvidence: Evidence[];
  scope: ScoringScope;
  contradictingStances: number;
  benignConsensusCeiling: number | null;
}): {
  raw: number;
  maliciousEvidenceFloor: number | null;
  maliciousFloorCorroborators: number | null;
  maliciousFloorSourceConfidence: number | null;
} {
  const raw = input.raw;
  const noFloor = {
    raw,
    maliciousEvidenceFloor: null,
    maliciousFloorCorroborators: null,
    maliciousFloorSourceConfidence: null,
  };
  if (
    !isHashIndicatorType(input.indicator.type) ||
    input.scope !== "external" ||
    input.benignConsensusCeiling !== null
  ) {
    return noFloor;
  }

  // Count the INDEPENDENT malicious-evidence dimensions present on this hash.
  let corroborators = 0;
  const hasAvConsensus = hasMeaningfulHashDetection(
    input.indicator.type,
    input.scoringEvidence,
    input.scope
  );
  if (hasAvConsensus) corroborators += 1;
  const detGrade = detonationEvidenceGrade(input.indicator.type, input.scoringEvidence);
  if (detGrade === "malicious") corroborators += 1;

  // Band-split within the av_consensus dimension. A meaningful VT detection that is
  // NOT strong (≥3 engines but only 8–15% of the panel) is a MARGINAL consensus. As
  // the SOLE malicious dimension it floors to investigate (MEDIUM/200), not
  // actionable (HIGH/500): measured across 120 fresh+aged MalwareBazaar hashes, the
  // 8–15% band holds ~0 real malware without a second (detonation) dimension, while
  // correlated heuristic FPs do live there — so the downgrade costs 0 measured
  // recall and reclaims precision. A strong (≥15%) lone consensus, and ANY case with
  // a second independent dimension (which composes to CRITICAL regardless of band),
  // are unchanged.
  const loneMarginalAv =
    corroborators === 1 &&
    hasAvConsensus &&
    !hasStrongHashDetection(input.indicator.type, input.scoringEvidence, input.scope);

  // A lone STRONG av_consensus is the sole malicious dimension AND clears the
  // ≥15% strong band — the case whose score was formerly flat at 500 regardless of
  // how heavy the consensus was. It now ramps within HIGH by detection ratio, and
  // carries the VT source confidence forward so confidence tracks it too.
  const loneStrongAv = corroborators === 1 && hasAvConsensus && !loneMarginalAv;
  const dominant = loneStrongAv
    ? dominantHashDetection(input.indicator.type, input.scoringEvidence, input.scope)
    : null;

  const contradicted = input.contradictingStances !== 0;
  let floorScore: number | null = null;
  let floorSourceConfidence: number | null = null;
  if (contradicted) {
    // A credible known-good contradiction (e.g. an NSRL hashset-membership row)
    // must keep a genuinely CLEAN file safe — but it must NOT fully veto a
    // MEANINGFUL multi-engine detection or a confirmed-malicious detonation, or a
    // signed / weaponized-known-good sample collapses to the benign floor. Such
    // authoritative-malicious evidence holds at MEDIUM (one band below the
    // uncontested HIGH): the contradiction CAPS the band, it doesn't erase the
    // detection. Thin/heuristic evidence stays below the meaningfulHashDetection
    // bar and yields no floor here, so a truly clean file with a spurious 1-2
    // engine flag + a known-good row still scores benign. A suspicious-only
    // detonation under contradiction is too weak to overcome the known-good row.
    if (corroborators >= 1) floorScore = SCORE_FLOOR_MEDIUM;
  } else if (loneMarginalAv) {
    // Sole malicious dimension is a marginal 8–15% VT consensus → investigate, not
    // actionable (the band-split; see the comment above).
    floorScore = SCORE_FLOOR_MEDIUM;
  } else if (loneStrongAv) {
    // Sole malicious dimension is a STRONG (≥15%) VT consensus → HIGH, ramped by
    // detection ratio within the band (500 at 15% → sub-critical ceiling at 100%)
    // instead of a flat 500. Confidence rides the VT source confidence downstream.
    floorScore = rampLoneStrongAv(dominant?.ratio ?? HASH_STRONG_MIN_RATIO);
    floorSourceConfidence = dominant?.sourceConfidence ?? null;
  } else if (corroborators >= 1) {
    floorScore = Math.min(
      SCORE_FLOOR_CRITICAL + 200, // SCORE_MAX (1000) — the ceiling of the scale.
      SCORE_FLOOR_HIGH + 300 * (corroborators - 1)
    );
  } else if (detGrade === "suspicious") {
    // Only a suspicious detonation — a weak signal, not confirmed-malicious.
    floorScore = SCORE_FLOOR_MEDIUM;
  }

  if (floorScore === null || raw >= floorScore) {
    // No qualifying evidence, or the additive score already clears the floor —
    // report the corroborators only when the floor actually SET the band (below),
    // so confidence coupling never fires on a naturally-high score.
    return noFloor;
  }
  return {
    // loneStrongAv already spreads within-band via rampLoneStrongAv; the flat
    // branches (200 marginal/suspicious/contradicted, 800 two-dimension) get the
    // same within-band resolution so they don't clump on the bare edge constant.
    raw: loneStrongAv ? floorScore : floorWithResolution(raw, floorScore),
    maliciousEvidenceFloor: raw,
    maliciousFloorCorroborators: corroborators,
    maliciousFloorSourceConfidence: floorSourceConfidence,
  };
}

// IP composable malicious-reputation floor — the IP analogue of the hash
// malicious-evidence floor, but for REPUTATION rather than first-party
// observation. An IP has no equivalent of a sandbox detonation the platform ran
// itself; every IP signal is a third party's reputation assertion. So this floor
// is deliberately more conservative than the hash one: it never reaches critical
// (reputation, however corroborated, is softer than an observed detonation) and
// it fires only when THREE genuinely independent reputation dimensions agree that
// this IP is actively malicious:
//   • community_reports  — AbuseIPDB high-confidence abuse (≥ IP_FLOOR_ABUSE_MIN_PCT)
//   • av_aggregator      — a STRONG VirusTotal multi-engine detection (≥ vtStrongRatio)
//   • internet_scanning  — GreyNoise classifies the IP MALICIOUS (not a benign scanner)
//
// The GreyNoise-malicious requirement is the explicit scanner gate the review
// called for: it is what distinguishes a documented attacker (fin7/lookup-hot:
// 90%+ abuse + strong VT + GreyNoise-malicious) from internet background
// radiation. A benign mass scanner reads GreyNoise-benign, which lands as a
// CONTRADICTING stance — so both the isMassScanner flag AND contradictingStances
// gate below independently keep this floor off scanners; we do not rely on the
// weight arithmetic landing right. The two strong reputation dimensions
// (abuse + VT) are the "two independent strong dimensions" of the composability
// principle; GreyNoise-malicious is the corroborator that resolves the
// scanner-vs-attacker ambiguity in the malicious direction.
//
// Gated exactly like the hash floor (external scope, no benign ceiling, no
// contradicting stance) plus the IP-specific !isMassScanner check. The trigger
// set is a strict subset of the analyst rubric's "high" matrix cell
// (abusePct ≥ 90 AND strong VT AND GreyNoise malicious → high), so any case this
// lifts is one the rubric already labels high — it can only close divergences,
// never open them. Floors to HIGH only; a case that already scores ≥ HIGH is
// untouched (raw >= floor short-circuits).
const IP_FLOOR_ABUSE_MIN_PCT = 90;

function abuseConfidencePct(claimValue: string): number | null {
  const match = claimValue.match(/AbuseIPDB:\s*(\d+)% abuse confidence/i);
  return match ? Number(match[1]) : null;
}

export function applyIpMaliciousReputationFloor(input: {
  raw: number;
  indicator: Indicator;
  scoringEvidence: Evidence[];
  scope: ScoringScope;
  contradictingStances: number;
  benignConsensusCeiling: number | null;
}): {
  raw: number;
  ipReputationFloor: number | null;
  ipReputationFloorDimensions: number | null;
} {
  const raw = input.raw;
  const noFloor = {
    raw,
    ipReputationFloor: null,
    ipReputationFloorDimensions: null,
  };
  if (
    input.indicator.type !== "ip" ||
    input.scope !== "external" ||
    input.benignConsensusCeiling !== null ||
    input.indicator.isMassScanner ||
    input.contradictingStances !== 0
  ) {
    return noFloor;
  }

  let strongAbuse = false;
  let strongVt = false;
  let greynoiseMalicious = false;
  for (const ev of input.scoringEvidence) {
    if (ev.signal !== "supporting") continue;
    if (ev.claimType === "reputation_assertion") {
      const abusePct = abuseConfidencePct(ev.claimValue);
      if (abusePct !== null) {
        if (abusePct >= IP_FLOOR_ABUSE_MIN_PCT) strongAbuse = true;
        continue;
      }
      const stats = parseVtAnalysisStatsFromClaim(ev.claimValue);
      if (stats && resolveVtReputationSignal(stats).consensusBand === "strong") {
        strongVt = true;
      }
    } else if (ev.claimType === "greynoise_classification") {
      if (/GreyNoise:\s*malicious/i.test(ev.claimValue)) greynoiseMalicious = true;
    }
  }

  // All three independent dimensions must agree. Two strong reputation dimensions
  // (abuse + VT) corroborated by GreyNoise-malicious → the documented-attacker
  // shape. Anything short of all three is left to the additive score / other
  // floors (a lone strong vendor is intentionally NOT floored — that's "the 62").
  if (!strongAbuse || !strongVt || !greynoiseMalicious) return noFloor;

  const floorScore = SCORE_FLOOR_HIGH;
  if (raw >= floorScore) return noFloor;
  return {
    raw: floorWithResolution(raw, floorScore),
    ipReputationFloor: raw,
    ipReputationFloorDimensions: 3,
  };
}

// IP corroborated-reputation MEDIUM floor — the softer sibling of the HIGH floor
// above. Where that floor demands the exact documented-attacker triple (abuse≥90 +
// strong VT + GreyNoise-malicious, no dissent → HIGH), this one lifts to MEDIUM
// ("investigate", a lead) in the two cases the HIGH floor deliberately leaves on
// the table but which must NOT read as LOW (corpus 1.7.0, provisional):
//
//   (a) CORROBORATED reputation — 2 independent STRONG dims OR 3 independent
//       MODERATE-or-above dims agree the IP is malicious (`assessCorroboration`).
//       Unlike the HIGH floor this does NOT bail on a contradicting stance: a lone
//       benign GreyNoise sensor must not veto two strong malicious vendors. That is
//       exactly syn_split_3v1 (AbuseIPDB 88% + strong VT, one benign GreyNoise) —
//       previously a false-negative LOW (83).
//   (b) LONE MAXIMAL AbuseIPDB (100%) — a single vendor at MAXIMUM confidence is a
//       lead worth investigating, not noise. Lone SUBMAXIMAL (75–99%) is left to the
//       additive score (stays LOW — "the 62"); only a maxed 100% is floored. The
//       oracle track (mal_strong: confirmed-malicious lone-100 IOC) agrees it flags.
//
// Same guards as the HIGH floor MINUS the contradicting-stance bail: external IP,
// no benign/mass-scanner ceiling, not a mass scanner. Floors to MEDIUM only; a case
// already ≥ MEDIUM (incl. one the HIGH floor just lifted) short-circuits.
export function applyIpCorroboratedReputationFloor(input: {
  raw: number;
  indicator: Indicator;
  scoringEvidence: Evidence[];
  scope: ScoringScope;
  benignConsensusCeiling: number | null;
  corroborated: boolean;
}): {
  raw: number;
  ipCorroboratedFloor: number | null;
} {
  const raw = input.raw;
  const noFloor = { raw, ipCorroboratedFloor: null };
  if (
    input.indicator.type !== "ip" ||
    input.scope !== "external" ||
    input.benignConsensusCeiling !== null ||
    input.indicator.isMassScanner
  ) {
    return noFloor;
  }

  let loneMaximalAbuse = false;
  if (!input.corroborated) {
    for (const ev of input.scoringEvidence) {
      if (ev.signal !== "supporting" || ev.claimType !== "reputation_assertion") continue;
      if (abuseConfidencePct(ev.claimValue) === 100) {
        loneMaximalAbuse = true;
        break;
      }
    }
  }

  if (!input.corroborated && !loneMaximalAbuse) return noFloor;

  const floorScore = SCORE_FLOOR_MEDIUM;
  if (raw >= floorScore) return noFloor;
  return { raw: floorWithResolution(raw, floorScore), ipCorroboratedFloor: raw };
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
  maliciousEvidenceFloor: number | null;
  /** IP reputation floor — three independent reputation dimensions already agreed
   *  this IP is actively malicious; a failed-brute-force disposition must not then
   *  undo that corroborated verdict (parity with the hash maliciousEvidenceFloor). */
  ipReputationFloor: number | null;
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
    input.maliciousEvidenceFloor === null &&
    input.ipReputationFloor === null &&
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
    // When the scaled value clears the floor it is already a spread, non-clumping
    // number; only the floor-win case needs within-band resolution so dampened IPs
    // don't all pile onto the bare floor constant.
    const scaled = raw * multiplier;
    const damped = scaled >= floor ? scaled : floorWithResolution(scaled, floor);
    if (damped < raw) {
      dispositionDampener = raw;
      raw = damped;
    }
  }
  return { raw, dispositionDampener };
}
