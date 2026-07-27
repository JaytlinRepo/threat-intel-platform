// Domain / URL scoring — weak vendor dissent earns partial credit without full consensus.

import { parseVtDetectionFromClaim } from "./scoring-hash";
import { getScoringParams } from "./scoring-params";
import { getVtStrongMaliciousRatio } from "./vt-reputation";
import type { Evidence, IndicatorType } from "./types";
import type { ScoringScope } from "./scoring";

const DOMAIN_WEAK_REPUTATION_BASE_MULTIPLIER = () =>
  getScoringParams().domainWeakBaseMultiplier;
const DOMAIN_WEAK_REPUTATION_RATIO_SCALE = () => getScoringParams().domainWeakRatioScale;

function isDomainLikeIndicatorType(type: IndicatorType): boolean {
  return type === "domain" || type === "url";
}

export function domainReputationWeightMultiplier(
  indicatorType: IndicatorType,
  ev: Evidence,
  scope: ScoringScope,
  context?: { attributeCorroboration?: boolean; corroborated?: boolean }
): number {
  if (scope !== "external" || !isDomainLikeIndicatorType(indicatorType)) return 1;
  if (ev.claimType !== "reputation_assertion" || ev.signal !== "supporting") return 1;

  const stats = parseVtDetectionFromClaim(ev.claimValue);
  if (!stats || stats.total === 0) return 1;

  const flagged = stats.malicious + stats.suspicious;
  const ratio = flagged / stats.total;
  if (flagged < 1) return 1;
  if (ratio >= getVtStrongMaliciousRatio()) {
    // Corroboration gate (see scoring-ip.ts): full strong-VT boost only when a 2nd
    // independent strong dimension agrees or attribution corroborates; a lone strong
    // vendor is gated to loneStrongVendorMultiplier ("lead, not verdict", rubric 1.3.0).
    const corroborated =
      (context?.corroborated ?? false) || (context?.attributeCorroboration ?? false);
    return corroborated
      ? getScoringParams().domainStrongVtMultiplier
      : getScoringParams().loneStrongVendorMultiplier;
  }

  // Corroborated minority VT: structured threat attribution (named family /
  // adversary / campaign / ATT&CK, curated or OTX) names this domain, so the
  // weak-band detection is a true positive, not noise. Requires an existing vendor
  // flag — attribution never lifts a zero-detection domain on its own.
  if (context?.attributeCorroboration && stats.malicious > 0) {
    return getScoringParams().domainStrongVtMultiplier;
  }

  return DOMAIN_WEAK_REPUTATION_BASE_MULTIPLIER() + ratio * DOMAIN_WEAK_REPUTATION_RATIO_SCALE();
}
