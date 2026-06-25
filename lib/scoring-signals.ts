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

/** Production or analyst assertions that this IOC mattered inside the tenant. */
export function hasTenantThreatSignal(indicator: Indicator, evidence: Evidence[]): boolean {
  if (indicator.internalObservation) return true;
  return evidence.some(
    (e) => TENANT_THREAT_CLAIMS.has(e.claimType) && e.signal === "supporting"
  );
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

/** Vendor claims contribute at reduced weight — they inform, not decide. */
export const VENDOR_EVIDENCE_WEIGHT = 0.45;

export function vendorEvidenceWeight(ev: Evidence, source: Source | undefined): number {
  if (!isVendorEvidence(ev, source)) return 1;
  return VENDOR_EVIDENCE_WEIGHT;
}
