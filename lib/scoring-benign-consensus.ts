/**
 * Benign-consensus / noise-domination detector.
 *
 * Some indicators accumulate "threat data" that is entirely soft: open-source
 * pulses, community votes, and low-confidence feed tags that link the value to
 * scattershot, unrelated malware — while the detection-grade sources (AV engine
 * consensus, sandbox, GreyNoise) classify it CLEAN. The canonical case is a
 * reserved documentation domain (example.com) that gets cited in tutorials and
 * PoC samples: 50 OTX pulses, a ThreatFox tag, some community votes — none of it
 * a real detection.
 *
 * Rather than an allowlist, we DETERMINE this from evidence we already collect:
 *   - detection-grade sources say benign (`hasVendorBenignSignal`), AND
 *   - nothing detection-grade or tenant-side says malicious, AND
 *   - there is still a malicious pull — which must therefore be soft attribution.
 *
 * When that holds, the malicious score is noise and should collapse to a benign
 * floor. This mirrors the existing mass-scanner ceiling: a community-relevance
 * signal that caps the score unless tenant telemetry overrides it.
 *
 * Pure + deterministic — no network, no DB — so it's fully unit-testable.
 */

import { hasVendorBenignSignal } from "@/lib/scoring-signals";
import { isHashIndicatorType, meaningfulHashDetection } from "@/lib/scoring-hash";
import { getVtStrongMaliciousRatio, parseVtAnalysisStatsFromClaim } from "@/lib/vt-reputation";
import type { ClaimType, Evidence, IndicatorType, Source } from "@/lib/types";

function isHashType(type: IndicatorType | undefined): boolean {
  return type != null && isHashIndicatorType(type);
}

/** Minimum engine panel size for a VT result to count as a benign consensus —
 *  a handful of engines is too thin to exonerate; a full panel is a real poll. */
const VT_BENIGN_MIN_PANEL = 10;
/** Fraction of the panel that must be clean (harmless + undetected) for a VT
 *  result with a minority of flags to read as an overwhelming clean consensus.
 *  Set high (≥95% clean ⇒ under ~1-in-20 engines dissenting) so a negligible
 *  minority reads benign, while a small-but-real dissent (e.g. 6/91 ≈ 6.6%) still
 *  earns low partial credit rather than being fully exonerated. */
const VT_BENIGN_MIN_CLEAN_SHARE = 0.95;

/**
 * True when a VirusTotal reputation row is an overwhelming clean AV consensus —
 * a real engine panel where the vast majority say clean and only a sub-threshold
 * minority flag it. Those 89-of-91 "not bad" verdicts are genuine benign evidence
 * about the true state — but because a real minority still flags the row, this
 * lifts *confidence* (via `dominantCleanConsensus`), it does NOT floor the score
 * the way a positive `contradicting` verdict does.
 *
 * NOT for hashes: a file is the malicious artifact itself and fresh malware
 * routinely shows low initial detection, so a clean majority never exonerates a
 * hash the way it does shared IP/domain infrastructure.
 */
function isDominantCleanVt(ev: Evidence, indicatorType: IndicatorType | undefined): boolean {
  if (ev.claimType !== "reputation_assertion") return false;
  if (isHashType(indicatorType)) return false;
  const stats = parseVtAnalysisStatsFromClaim(ev.claimValue);
  if (!stats) return false;
  const flagged = stats.malicious + stats.suspicious;
  const clean = stats.harmless + stats.undetected;
  const total = flagged + clean;
  if (total < VT_BENIGN_MIN_PANEL) return false;
  const ratio = flagged / total;
  // A sub-strong minority against a dominant clean majority.
  return ratio < getVtStrongMaliciousRatio() && clean / total >= VT_BENIGN_MIN_CLEAN_SHARE;
}

/** Claim types that represent a direct detection/observation of maliciousness,
 *  not an association or a crowd label. A supporting claim of one of these from
 *  a credible source is authoritative — it blocks noise suppression. */
const DETECTION_MALICIOUS_CLAIMS = new Set<ClaimType>([
  "sandbox_detonation",
  "sigma_match",
  "yara_match",
]);

/** A supporting `reputation_assertion` from a source at least this reliable is
 *  treated as an authoritative malicious detection (real AV/vendor consensus),
 *  not a crowd vote. Below this, it's soft. */
const AUTHORITATIVE_SOURCE_RELIABILITY = 0.75;

/** A supporting `malware_association` from a source at least this reliable is a
 *  curated threat-feed attribution to a named family / active C2 (e.g. ThreatFox
 *  "botnet_cc · Cobalt Strike") — authoritative. Below this (OTX pulses ~0.55) it
 *  is a scattershot crowd tag and stays soft. Sits below the reputation bar so
 *  curated feeds like abuse.ch (0.72) count while crowd sources do not. */
/** Curated threat-feed reliability floor — abuse.ch/ThreatFox (~0.72), Mandiant,
 *  MISP, Recorded Future. Below this, attribution is treated as soft community noise. */
export const CURATED_FEED_RELIABILITY = 0.7;

export interface BenignConsensusAssessment {
  /** Detection-grade consensus says benign AND the only malicious pull is soft. */
  noiseDominated: boolean;
  /**
   * An overwhelming clean AV majority (e.g. 89-of-91 vendors "not bad") with a
   * sub-threshold minority flag and nothing authoritative-malicious. This is a
   * high-CERTAINTY read, not a score verdict — the minority flag is real, so it
   * must NOT floor the score. Callers use this to lift *confidence* only.
   */
  dominantCleanConsensus: boolean;
  /** A credible detection-grade source classifies the IOC benign/clean. */
  authoritativeBenign: boolean;
  /** A credible detection-grade source (or tenant telemetry) flags it malicious. */
  authoritativeMalicious: boolean;
  /** Count of supporting evidence that is soft (attribution/community/low-rel). */
  softSupportingCount: number;
  /** Fraction of supporting evidence that is soft (0..1). */
  crowdMaliciousShare: number;
  reason: string | null;
}

function isAuthoritativeMalicious(
  ev: Evidence,
  source: Source | undefined,
  indicatorType: IndicatorType | undefined
): boolean {
  if (ev.signal !== "supporting") return false;
  // Tenant telemetry / analyst conviction — first-party, always authoritative.
  if (source && (source.category === "internal" || source.category === "human")) return true;
  // Direct detection of malicious behavior.
  if (DETECTION_MALICIOUS_CLAIMS.has(ev.claimType)) return true;
  if (ev.claimType === "greynoise_classification") return true;
  // A meaningful VT hash detection (≥3 engines AND ≥8% of the panel) is authoritative
  // on a hash: the file is the malicious artifact itself, so a real multi-engine
  // detection is not "soft" even when the AV aggregator's source reliability sits
  // below the reputation bar (VT ~0.7 < 0.75). Without this, a CIRCL/NSRL known-good
  // `contradicting` row would make the verdict noise-dominated and collapse a hash
  // that carries real malicious AV consensus to the benign floor.
  if (isHashType(indicatorType) && meaningfulHashDetection(ev)) return true;
  // AV/vendor reputation consensus from a credible source (not a community vote) —
  // UNLESS the row's own engine panel is overwhelmingly clean. A 2-of-91 "flag"
  // is a minority dissent, not an authoritative malicious detection, so it must
  // not block the benign consensus its own 89 clean engines establish.
  if (
    ev.claimType === "reputation_assertion" &&
    (source?.reliability ?? 0) >= AUTHORITATIVE_SOURCE_RELIABILITY &&
    !isDominantCleanVt(ev, indicatorType)
  ) {
    return true;
  }
  // Named-family / active-C2 attribution from a curated threat feed (abuse.ch /
  // ThreatFox, Mandiant, MISP, Recorded Future) — not a scattershot OTX pulse.
  if (
    ev.claimType === "malware_association" &&
    (source?.reliability ?? 0) >= CURATED_FEED_RELIABILITY
  ) {
    return true;
  }
  return false;
}

/**
 * Determine whether an indicator's malicious score is noise-dominated —
 * detection-grade sources say clean while soft attribution props the score up.
 *
 * @param tenantThreat scope-aware tenant threat flag from the caller. In external
 *   scope this is false (community scoring never sees tenant signal); in full
 *   scope it reflects internal observation / telemetry and blocks suppression.
 */
export function assessBenignConsensus(
  evidence: Evidence[],
  sources: Record<string, Source>,
  options?: { tenantThreat?: boolean; indicatorType?: IndicatorType }
): BenignConsensusAssessment {
  const indicatorType = options?.indicatorType;
  // A vendor `contradicting` row is a detection-grade "we looked and it's clean"
  // POSITIVE benign verdict — it collapses the score. A dominant clean AV majority
  // that still carries a minority flag is NOT a contradicting verdict: it speaks
  // to certainty, not to flooring the score, so it is kept SEPARATE and only used
  // to lift confidence downstream.
  const vendorBenign = hasVendorBenignSignal(evidence, sources);
  const dominantCleanVt = evidence.some((e) => isDominantCleanVt(e, indicatorType));
  const authoritativeBenign = vendorBenign || dominantCleanVt;
  const supporting = evidence.filter((e) => e.signal === "supporting");

  const authoritativeMalicious =
    Boolean(options?.tenantThreat) ||
    supporting.some((e) => isAuthoritativeMalicious(e, sources[e.sourceId], indicatorType));

  const softSupporting = supporting.filter(
    (e) => !isAuthoritativeMalicious(e, sources[e.sourceId], indicatorType)
  );
  const crowdMaliciousShare =
    supporting.length === 0 ? 0 : softSupporting.length / supporting.length;

  // Score-collapsing suppression requires a detection-grade CONTRADICTING stance.
  // A clean AV majority alone never floors the score — see dominantCleanConsensus.
  const noiseDominated =
    vendorBenign && !authoritativeMalicious && supporting.length > 0;

  // Confidence-only signal: overwhelming clean AV majority, nothing malicious that
  // is authoritative. Decisive about the true state without collapsing the score.
  const dominantCleanConsensus = dominantCleanVt && !authoritativeMalicious;

  return {
    noiseDominated,
    dominantCleanConsensus,
    authoritativeBenign,
    authoritativeMalicious,
    softSupportingCount: softSupporting.length,
    crowdMaliciousShare,
    reason: noiseDominated
      ? "Detection-grade sources classify this as clean; the malicious signals are all soft attribution or community reports, so the score is discounted as noise."
      : null,
  };
}

/** Score ceiling applied when an indicator is benign-consensus / noise-dominated.
 *  A nominal "assessed benign" floor rather than a hard 0, so it reads as
 *  "we looked and it's clean," not "no data." Tunable. */
export const BENIGN_CONSENSUS_CEILING = 5;
