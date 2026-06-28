import type { IndicatorCveLink, Vulnerability } from "@/lib/types";
import { linksForCve, linksForIndicator, linksForVulnerability } from "./cve-links";

/** CVE surfaces in product UI only when an explicit indicator link exists. */
export function isIndicatorRelatedVulnerability(
  vulnerability: Vulnerability,
  links: IndicatorCveLink[] | undefined | null
): boolean {
  return linksForCve(links, vulnerability.cveId).length > 0;
}

export function filterIndicatorRelatedVulnerabilities(
  vulnerabilities: Vulnerability[],
  links: IndicatorCveLink[] | undefined | null
): Vulnerability[] {
  return vulnerabilities.filter((v) => isIndicatorRelatedVulnerability(v, links));
}

export function vulnerabilitiesForIndicator(
  vulnerabilities: Vulnerability[],
  links: IndicatorCveLink[] | undefined | null,
  indicatorId: string
): Vulnerability[] {
  const cveIds = new Set(linksForIndicator(links, indicatorId).map((l) => l.cveId));
  return filterIndicatorRelatedVulnerabilities(vulnerabilities, links).filter((v) =>
    cveIds.has(v.cveId)
  );
}

export { linksForIndicator, linksForCve, linksForVulnerability } from "./cve-links";

// Legacy grounding helpers — still used for vulnerability detail ancillary context.
export type { VulnerabilityGrounding } from "@/lib/types";

export function isCustomerGroundedVulnerability(vulnerability: {
  groundings: { length: number };
}): boolean {
  return vulnerability.groundings.length > 0;
}

export function filterCustomerVulnerabilities<T extends { groundings: { length: number } }>(
  vulnerabilities: T[]
): T[] {
  return vulnerabilities.filter(isCustomerGroundedVulnerability);
}

export function indicatorIdsFromGroundings(
  groundings: Array<{ kind: string; id: string }>
): string[] {
  return groundings.filter((g) => g.kind === "indicator").map((g) => g.id);
}

export function mergeRelatedIndicatorIds(vulnerability: {
  groundings: Array<{ kind: string; id: string }>;
  relatedIndicatorIds: string[];
}): string[] {
  return Array.from(
    new Set([...vulnerability.relatedIndicatorIds, ...indicatorIdsFromGroundings(vulnerability.groundings)])
  );
}

export function groundingKindLabel(kind: "indicator" | "event" | "case" | "asset"): string {
  return {
    indicator: "Indicator sighting",
    event: "Platform event",
    case: "Case",
    asset: "Affected asset",
  }[kind];
}
