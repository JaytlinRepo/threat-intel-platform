// Threat-focus visibility — must stay aligned with scoring, presentation, and
// recommendations. One evaluation path for suppress vs surface decisions.

import { indexEvidenceByIndicatorId } from "@/lib/evidence-index";
import { computeIndicatorRecommendation } from "@/lib/indicator-recommendation";
import {
  computeIndicatorVerdict,
  isMassScannerWithoutInternalObservation,
  verdictPresentation,
} from "@/lib/indicator-verdict";
import { SCORE_FLOOR_MEDIUM } from "@/lib/scoring";
import {
  hasTenantThreatSignal,
  hasVendorBenignSignal,
  tenantVendorThreatConflict,
} from "@/lib/scoring-signals";
import type { Evidence, Indicator, Source, Verdict } from "@/lib/types";

export const INTERNET_NOISE_TAG = "internet-noise";

export type InternetNoiseReason =
  | "tenant_relevant"
  | "mass_scanner_no_tenant_sighting"
  | "vendor_benign_low_signal"
  | "commodity_scanning"
  | "high_risk_activity"
  | "elevated_score";

const HIGH_RISK_ACTIVITY = new Set<Indicator["activityClass"]>([
  "c2",
  "phishing_infrastructure",
  "credential_harvesting",
  "malware_distribution",
  "lateral_movement",
  "exfiltration",
  "exploit_kit",
]);

export interface IndicatorThreatFocusDecision {
  verdict: Verdict;
  tenantThreat: boolean;
  vendorBenign: boolean;
  tenantVendorConflict: boolean;
  massScannerNoise: boolean;
  suppressInThreatFocusView: boolean;
  suppressReason: InternetNoiseReason;
  summary: string;
  recommendationAction: ReturnType<typeof computeIndicatorRecommendation>["action"];
  enforcementPosture: ReturnType<typeof verdictPresentation>["enforcementPosture"];
}

function scopeEvidence(indicatorId: string, evidence: Evidence[]): Evidence[] {
  return evidence.filter(
    (e) => e.subjectId === indicatorId && e.subjectKind === "indicator"
  );
}

/**
 * Decide whether an indicator is hidden from default threat-focused views.
 * Rules are derived from the same inputs as score chips and recommendations.
 */
export function evaluateIndicatorThreatFocus(input: {
  indicator: Indicator;
  evidence: Evidence[];
  sources: Record<string, Source>;
}): IndicatorThreatFocusDecision {
  const { indicator, sources } = input;
  const scoped = scopeEvidence(indicator.id, input.evidence);
  const verdict = computeIndicatorVerdict(indicator, scoped, sources);
  const tenantThreat = hasTenantThreatSignal(indicator, scoped);
  const vendorBenign = hasVendorBenignSignal(scoped, sources);
  const tenantVendorConflict = tenantVendorThreatConflict(indicator, scoped, sources);
  const massScannerNoise = isMassScannerWithoutInternalObservation(indicator) && !tenantThreat;
  const presentation = verdictPresentation(indicator, verdict, scoped);
  const recommendation = computeIndicatorRecommendation(indicator, verdict, scoped, sources);

  let suppressInThreatFocusView = false;
  let suppressReason: InternetNoiseReason = "tenant_relevant";
  let summary = "Retained in default threat view";

  // Never hide what tenant telemetry or decisive scoring already elevated.
  if (tenantThreat || tenantVendorConflict) {
    summary = tenantVendorConflict
      ? "Tenant telemetry conflicts with vendor benign — keep visible"
      : "Observed or asserted inside your environment";
    return {
      verdict,
      tenantThreat,
      vendorBenign,
      tenantVendorConflict,
      massScannerNoise,
      suppressInThreatFocusView: false,
      suppressReason: "tenant_relevant",
      summary,
      recommendationAction: recommendation.action,
      enforcementPosture: presentation.enforcementPosture,
    };
  }

  if (recommendation.action === "block") {
    summary = "Recommendation is block — keep visible";
    return {
      verdict,
      tenantThreat,
      vendorBenign,
      tenantVendorConflict,
      massScannerNoise,
      suppressInThreatFocusView: false,
      suppressReason: "elevated_score",
      summary,
      recommendationAction: recommendation.action,
      enforcementPosture: presentation.enforcementPosture,
    };
  }

  if (HIGH_RISK_ACTIVITY.has(indicator.activityClass)) {
    summary = "High-risk activity class warrants analyst review";
    return {
      verdict,
      tenantThreat,
      vendorBenign,
      tenantVendorConflict,
      massScannerNoise,
      suppressInThreatFocusView: false,
      suppressReason: "high_risk_activity",
      summary,
      recommendationAction: recommendation.action,
      enforcementPosture: presentation.enforcementPosture,
    };
  }

  // Medium+ score wins over internet-noise / mass-scanner labels. Dual-use
  // infra (Tor exits, commodity scanners with real malice weight) must stay
  // visible in the default Workbench — otherwise the filter hides the top of
  // the ranked queue and leaves only low-signal rows.
  if (verdict.score >= SCORE_FLOOR_MEDIUM) {
    summary = "Score at or above medium floor — keep visible";
    return {
      verdict,
      tenantThreat,
      vendorBenign,
      tenantVendorConflict,
      massScannerNoise,
      suppressInThreatFocusView: false,
      suppressReason: "elevated_score",
      summary,
      recommendationAction: recommendation.action,
      enforcementPosture: presentation.enforcementPosture,
    };
  }

  if (
    massScannerNoise ||
    indicator.tags.includes(INTERNET_NOISE_TAG)
  ) {
    suppressInThreatFocusView = true;
    suppressReason = "mass_scanner_no_tenant_sighting";
    summary = "Internet-wide noise — no tenant sightings";
  } else if (
    recommendation.action === "allow" &&
    vendorBenign &&
    verdict.score < SCORE_FLOOR_MEDIUM
  ) {
    suppressInThreatFocusView = true;
    suppressReason = "vendor_benign_low_signal";
    summary = "Vendor context only — benign global classification";
  } else if (
    recommendation.action === "allow" &&
    indicator.activityClass === "scanning"
  ) {
    suppressInThreatFocusView = true;
    suppressReason = "commodity_scanning";
    summary = "Commodity scanning without tenant context";
  } else if (
    recommendation.action === "monitor" &&
    massScannerNoise
  ) {
    suppressInThreatFocusView = true;
    suppressReason = "mass_scanner_no_tenant_sighting";
    summary = "Mass scanner — monitor only, not tenant-relevant";
  }

  return {
    verdict,
    tenantThreat,
    vendorBenign,
    tenantVendorConflict,
    massScannerNoise,
    suppressInThreatFocusView,
    suppressReason,
    summary,
    recommendationAction: recommendation.action,
    enforcementPosture: presentation.enforcementPosture,
  };
}

/** Exact IOC value typed in search — always retrievable even when noise-suppressed. */
export function isExactIndicatorValueLookup(
  lookup: string | undefined,
  indicator: Indicator
): boolean {
  const needle = lookup?.trim().toLowerCase();
  if (!needle) return false;
  return indicator.value.toLowerCase() === needle;
}

export function applyThreatFocusViewFilter(
  candidates: Indicator[],
  evidence: Evidence[],
  sources: Record<string, Source>,
  options: {
    focusOnThreats: boolean;
    /** When set, exact value matches are always included. */
    exactLookupValue?: string;
    /** Facet: mass scanners only — bypass noise filter. */
    massScannersOnly?: boolean;
  }
): { visible: Indicator[]; suppressed: Indicator[]; suppressedCount: number } {
  if (!options.focusOnThreats || options.massScannersOnly) {
    const active = candidates.filter((i) => i.state !== "deprecated");
    return { visible: active, suppressed: [], suppressedCount: 0 };
  }

  const visible: Indicator[] = [];
  const suppressed: Indicator[] = [];
  const visibleIds = new Set<string>();

  const evidenceById = indexEvidenceByIndicatorId(evidence);

  for (const indicator of candidates) {
    if (indicator.state === "deprecated") continue;

    const decision = evaluateIndicatorThreatFocus({
      indicator,
      evidence: evidenceById.get(indicator.id) ?? [],
      sources,
    });
    const exactHit = isExactIndicatorValueLookup(options.exactLookupValue, indicator);

    if (!decision.suppressInThreatFocusView || exactHit) {
      if (!visibleIds.has(indicator.id)) {
        visible.push(indicator);
        visibleIds.add(indicator.id);
      }
    } else {
      suppressed.push(indicator);
    }
  }

  return {
    visible,
    suppressed,
    suppressedCount: suppressed.length,
  };
}
