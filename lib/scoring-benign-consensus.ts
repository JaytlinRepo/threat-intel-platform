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
import type { ClaimType, Evidence, Source } from "@/lib/types";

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
const CURATED_FEED_RELIABILITY = 0.7;

export interface BenignConsensusAssessment {
  /** Detection-grade consensus says benign AND the only malicious pull is soft. */
  noiseDominated: boolean;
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

function isAuthoritativeMalicious(ev: Evidence, source: Source | undefined): boolean {
  if (ev.signal !== "supporting") return false;
  // Tenant telemetry / analyst conviction — first-party, always authoritative.
  if (source && (source.category === "internal" || source.category === "human")) return true;
  // Direct detection of malicious behavior.
  if (DETECTION_MALICIOUS_CLAIMS.has(ev.claimType)) return true;
  if (ev.claimType === "greynoise_classification") return true;
  // AV/vendor reputation consensus from a credible source (not a community vote).
  if (
    ev.claimType === "reputation_assertion" &&
    (source?.reliability ?? 0) >= AUTHORITATIVE_SOURCE_RELIABILITY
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
  options?: { tenantThreat?: boolean }
): BenignConsensusAssessment {
  const authoritativeBenign = hasVendorBenignSignal(evidence, sources);
  const supporting = evidence.filter((e) => e.signal === "supporting");

  const authoritativeMalicious =
    Boolean(options?.tenantThreat) ||
    supporting.some((e) => isAuthoritativeMalicious(e, sources[e.sourceId]));

  const softSupporting = supporting.filter(
    (e) => !isAuthoritativeMalicious(e, sources[e.sourceId])
  );
  const crowdMaliciousShare =
    supporting.length === 0 ? 0 : softSupporting.length / supporting.length;

  const noiseDominated =
    authoritativeBenign && !authoritativeMalicious && supporting.length > 0;

  return {
    noiseDominated,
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
