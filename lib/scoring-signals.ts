// Tenant vs vendor signal helpers — internal environment outweighs open-source enrichment.

import { isEnrichmentEvidence, isEnrichmentSource } from "@/lib/source-contributions";
import type { ClaimType, Evidence, Indicator, Source } from "@/lib/types";

/** Claim types that represent tenant-side threat telemetry or analyst conviction. */
export const TENANT_THREAT_CLAIMS = new Set<ClaimType>([
  "network_telemetry",
  "human_analyst_assertion",
  "sigma_match",
  "sandbox_detonation",
]);

/** Tenant-side claim types — network_telemetry counts only from non-vendor sources. */
export function hasTenantThreatSignal(
  indicator: Indicator,
  evidence: Evidence[],
  sources: Record<string, Source> = {}
): boolean {
  if (indicator.internalObservation) return true;
  return evidence.some((e) => {
    if (!TENANT_THREAT_CLAIMS.has(e.claimType) || e.signal !== "supporting") return false;
    const source = sources[e.sourceId];
    if (isVendorEvidence(e, source)) return false;
    if (source?.category === "internal" || source?.category === "human") return true;
    return !isEnrichmentEvidence(e);
  });
}

const INTERNAL_SOURCE_CATEGORIES = new Set<Source["category"]>(["internal", "human"]);

/** Evidence from feeds, vendors, partners, and open sources — not tenant environment. */
export function isExternalScoringEvidence(
  ev: Evidence,
  source: Source | undefined
): boolean {
  if (source && INTERNAL_SOURCE_CATEGORIES.has(source.category)) return false;
  return true;
}

export function filterExternalScoringEvidence(
  evidence: Evidence[],
  sources: Record<string, Source>
): Evidence[] {
  return evidence.filter((ev) => isExternalScoringEvidence(ev, sources[ev.sourceId]));
}

export function isVendorEvidence(ev: Evidence, source: Source | undefined): boolean {
  if (!source) return isEnrichmentEvidence(ev);
  return isEnrichmentSource(source) || isEnrichmentEvidence(ev);
}

/** External enrichment classifying the IOC as benign / low-risk globally. */
export function hasVendorBenignSignal(
  evidence: Evidence[],
  sources: Record<string, Source>
): boolean {
  return evidence.some((e) => {
    if (e.signal !== "contradicting") return false;
    const source = sources[e.sourceId];
    if (e.claimType === "greynoise_classification") return true;
    if (e.claimType === "reputation_assertion" && isVendorEvidence(e, source)) return true;
    return false;
  });
}

/** Tenant telemetry and vendor benign disagree — your environment may see more risk. */
export function tenantVendorThreatConflict(
  indicator: Indicator,
  evidence: Evidence[],
  sources: Record<string, Source>
): boolean {
  return hasTenantThreatSignal(indicator, evidence) && hasVendorBenignSignal(evidence, sources);
}

/** Vendor claims contribute at reduced weight — they inform, not decide.
 *  Tenant telemetry (weight 1.0) still outweighs any single vendor. */
export const VENDOR_EVIDENCE_WEIGHT = 0.6;

export function vendorEvidenceWeight(
  ev: Evidence,
  source: Source | undefined,
  options?: { externalOnly?: boolean }
): number {
  if (options?.externalOnly) return 1;
  if (!isVendorEvidence(ev, source)) return 1;
  return VENDOR_EVIDENCE_WEIGHT;
}
