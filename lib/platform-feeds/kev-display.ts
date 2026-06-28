import type { Evidence, IndicatorCveLink, Vulnerability } from "../types";
import { isOnKevCatalog } from "./registry";
import { PLATFORM_SOURCE_IDS } from "./sources";
import { filterIndicatorRelatedVulnerabilities } from "../vulnerabilities/grounding";

/** True when materialized CISA KEV evidence exists for this tracked vulnerability. */
export function vulnerabilityHasKevEvidence(
  vulnerability: Vulnerability,
  evidence: Evidence[]
): boolean {
  return evidence.some(
    (e) =>
      e.subjectId === vulnerability.id &&
      e.subjectKind === "vulnerability" &&
      e.claimType === "known_exploited" &&
      e.sourceId === PLATFORM_SOURCE_IDS.cisaKev
  );
}

/** Count indicator-linked vulnerabilities on the CISA KEV catalog. */
export function countKevVulnerabilities(
  vulnerabilities: Vulnerability[],
  evidence: Evidence[],
  links: IndicatorCveLink[]
): number {
  return filterIndicatorRelatedVulnerabilities(vulnerabilities, links).filter(
    (v) => vulnerabilityHasKevEvidence(v, evidence) || isOnKevCatalog(v.cveId)
  ).length;
}

export {
  isCustomerGroundedVulnerability,
  filterCustomerVulnerabilities,
  isIndicatorRelatedVulnerability,
  filterIndicatorRelatedVulnerabilities,
  vulnerabilitiesForIndicator,
} from "../vulnerabilities/grounding";
