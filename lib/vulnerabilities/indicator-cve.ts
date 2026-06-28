import { materializeVulnerabilityEvidence } from "@/lib/platform-feeds/materialize";
import { isValidCveId, normalizeCveId } from "@/lib/platform-feeds/cve-id";
import { getCveSnapshot, loadPlatformFeedSeed } from "@/lib/platform-feeds/registry";
import type {
  Evidence,
  Indicator,
  IndicatorCveLink,
  IndicatorCveLinkSource,
  IndicatorCveRelationshipType,
  Vulnerability,
  VulnerabilityGrounding,
} from "@/lib/types";
import { findLink, linkLookupKey, linksForCve, makeLinkId } from "./cve-links";
import { vulnerabilityLookupKey } from "./lookup";

const CVE_INLINE_PATTERN = /CVE-\d{4}-\d{4,}/gi;

/** Pull CVE ids referenced on an indicator (tags like `cve-2024-3400` or inline text). */
export function extractCveIdsFromIndicator(
  indicator: Pick<Indicator, "tags" | "description">
): string[] {
  const ids = new Set<string>();
  for (const tag of indicator.tags) {
    if (isValidCveId(tag)) ids.add(normalizeCveId(tag));
    const shorthand = tag.match(/^cve-(\d{4}-\d{4,})$/i);
    if (shorthand) ids.add(normalizeCveId(`CVE-${shorthand[1]}`));
  }
  if (indicator.description) {
    for (const match of indicator.description.matchAll(CVE_INLINE_PATTERN)) {
      if (isValidCveId(match[0])) ids.add(normalizeCveId(match[0]));
    }
  }
  return [...ids];
}

/** Stable tenant vulnerability id derived from CVE — materialized on first indicator link. */
export function vulnerabilityIdForCve(cveId: string): string {
  return `vuln_${normalizeCveId(cveId).replace(/-/g, "_").toLowerCase()}`;
}

export interface IndicatorCveLinkInput {
  trackedBy: string;
  observedAt?: string;
  relationshipType?: IndicatorCveRelationshipType;
  source?: IndicatorCveLinkSource;
  confidence?: number;
  context?: string;
  caseId?: string;
  campaignId?: string;
  reportRef?: string;
  description?: string;
  tags?: string[];
  extraGroundings?: VulnerabilityGrounding[];
}

export interface IndicatorCveLinkageResult {
  indicatorCveLinks: IndicatorCveLink[];
  vulnerabilities: Vulnerability[];
  evidence: Evidence[];
  linkId?: string;
  vulnerabilityId?: string;
}

function indicatorGrounding(indicator: Indicator, observedAt: string): VulnerabilityGrounding {
  return {
    kind: "indicator",
    id: indicator.id,
    label: `${indicator.type}: ${indicator.value}`,
    observedAt,
  };
}

function mergeGroundings(
  existing: VulnerabilityGrounding[],
  incoming: VulnerabilityGrounding[]
): VulnerabilityGrounding[] {
  const byKey = new Map(existing.map((g) => [`${g.kind}:${g.id}`, g]));
  for (const g of incoming) {
    byKey.set(`${g.kind}:${g.id}`, g);
  }
  return [...byKey.values()];
}

function appendPlatformEvidence(evidence: Evidence[], vulnerabilityId: string, cveId: string): Evidence[] {
  const platformRows = materializeVulnerabilityEvidence(vulnerabilityId, cveId);
  const existingIds = new Set(evidence.map((e) => e.id));
  return [...evidence, ...platformRows.filter((row) => !existingIds.has(row.id))];
}

function upsertLink(
  links: IndicatorCveLink[],
  indicator: Indicator,
  cveId: string,
  input: IndicatorCveLinkInput
): { links: IndicatorCveLink[]; link: IndicatorCveLink } {
  const canonical = normalizeCveId(cveId);
  const now = input.observedAt ?? new Date().toISOString();
  const existing = findLink(links, indicator.id, canonical);
  const link: IndicatorCveLink = existing
    ? {
        ...existing,
        relationshipType: input.relationshipType ?? existing.relationshipType,
        source: input.source ?? existing.source,
        confidence: input.confidence ?? existing.confidence,
        context: input.context ?? existing.context,
        caseId: input.caseId ?? existing.caseId,
        campaignId: input.campaignId ?? existing.campaignId,
        reportRef: input.reportRef ?? existing.reportRef,
        linkedAt: now,
        linkedBy: input.trackedBy,
      }
    : {
        id: makeLinkId(indicator.id, canonical),
        indicatorId: indicator.id,
        cveId: canonical,
        relationshipType: input.relationshipType ?? "investigation_linked",
        source: input.source ?? "analyst",
        linkedAt: now,
        linkedBy: input.trackedBy,
        confidence: input.confidence ?? 0.75,
        context: input.context,
        caseId: input.caseId,
        campaignId: input.campaignId,
        reportRef: input.reportRef,
      };

  const without = links.filter(
    (l) => linkLookupKey(l.indicatorId, l.cveId) !== linkLookupKey(link.indicatorId, link.cveId)
  );
  return { links: [link, ...without], link };
}

function materializeVulnerabilityForCve(
  vulnerabilities: Vulnerability[],
  evidence: Evidence[],
  cveId: string,
  cveLinks: IndicatorCveLink[],
  indicators: Indicator[],
  input: IndicatorCveLinkInput
): { vulnerabilities: Vulnerability[]; evidence: Evidence[]; vulnerabilityId: string } {
  const canonical = normalizeCveId(cveId);
  const vulnId = vulnerabilityIdForCve(canonical);
  const snapshot = getCveSnapshot(canonical);
  const now = input.observedAt ?? new Date().toISOString();

  const indicatorGroundings = cveLinks
    .map((link) => {
      const indicator = indicators.find((i) => i.id === link.indicatorId);
      if (!indicator) return null;
      return indicatorGrounding(indicator, link.linkedAt);
    })
    .filter((g): g is VulnerabilityGrounding => Boolean(g));

  const caseGroundings: VulnerabilityGrounding[] = cveLinks
    .filter((l) => l.caseId)
    .map((l) => ({
      kind: "case" as const,
      id: l.caseId!,
      label: `Case ${l.caseId}`,
      observedAt: l.linkedAt,
    }));

  const relatedIndicatorIds = [...new Set(cveLinks.map((l) => l.indicatorId))];
  const groundings = mergeGroundings(
    [...indicatorGroundings, ...caseGroundings, ...(input.extraGroundings ?? [])],
    []
  );

  const existingIdx = vulnerabilities.findIndex(
    (v) => vulnerabilityLookupKey(v.cveId) === vulnerabilityLookupKey(canonical)
  );

  const vulnerability: Vulnerability = {
    id: vulnId,
    cveId: canonical,
    trackedAt: existingIdx >= 0 ? vulnerabilities[existingIdx]!.trackedAt : now,
    trackedBy: input.trackedBy,
    sensitivity: "TLP:AMBER",
    description:
      input.description ??
      cveLinks.find((l) => l.context)?.context ??
      (snapshot?.kev
        ? `CISA KEV — ${snapshot.kev.vulnerabilityName}`
        : snapshot?.nvd?.description?.slice(0, 240)),
    tags: input.tags ?? (snapshot?.kev ? ["kev"] : []),
    groundings,
    relatedIndicatorIds,
  };

  const nextVulns =
    existingIdx >= 0
      ? vulnerabilities.map((v, i) => (i === existingIdx ? vulnerability : v))
      : [vulnerability, ...vulnerabilities];

  return {
    vulnerabilities: nextVulns,
    evidence: appendPlatformEvidence(evidence, vulnId, canonical),
    vulnerabilityId: vulnId,
  };
}

/**
 * Create or update an explicit indicator↔CVE link and materialize tenant vulnerability state.
 */
export function linkCveToIndicatorInMemory(
  indicatorCveLinks: IndicatorCveLink[],
  vulnerabilities: Vulnerability[],
  evidence: Evidence[],
  indicators: Indicator[],
  indicator: Indicator,
  cveId: string,
  input: IndicatorCveLinkInput
): IndicatorCveLinkageResult {
  loadPlatformFeedSeed();
  const canonical = normalizeCveId(cveId);
  if (!isValidCveId(canonical)) {
    return { indicatorCveLinks, vulnerabilities, evidence };
  }

  const { links, link } = upsertLink(indicatorCveLinks, indicator, canonical, input);
  const cveLinks = linksForCve(links, canonical);
  const materialized = materializeVulnerabilityForCve(
    vulnerabilities,
    evidence,
    canonical,
    cveLinks,
    indicators,
    input
  );

  return {
    indicatorCveLinks: links,
    vulnerabilities: materialized.vulnerabilities,
    evidence: materialized.evidence,
    linkId: link.id,
    vulnerabilityId: materialized.vulnerabilityId,
  };
}

/** Infer links from CVE tags on an indicator (lower confidence fallback). */
export function syncInferredCveLinksForIndicator(
  indicatorCveLinks: IndicatorCveLink[],
  vulnerabilities: Vulnerability[],
  evidence: Evidence[],
  indicators: Indicator[],
  indicator: Indicator,
  input: Pick<IndicatorCveLinkInput, "trackedBy" | "observedAt">
): IndicatorCveLinkageResult {
  const cveIds = extractCveIdsFromIndicator(indicator);
  return cveIds.reduce<IndicatorCveLinkageResult>(
    (acc, cveId) => {
      if (findLink(acc.indicatorCveLinks, indicator.id, cveId)) return acc;
      return linkCveToIndicatorInMemory(
        acc.indicatorCveLinks,
        acc.vulnerabilities,
        acc.evidence,
        indicators,
        indicator,
        cveId,
        {
          ...input,
          relationshipType: "investigation_linked",
          source: "tag_inferred",
          confidence: 0.55,
          context: "Inferred from CVE reference on indicator tags or description.",
        }
      );
    },
    { indicatorCveLinks, vulnerabilities, evidence }
  );
}

/** Bootstrap tenant CVE state from explicit links + materialize platform corpora. */
export function buildTenantCveStateFromLinks(
  indicators: Indicator[],
  links: IndicatorCveLink[],
  options: { trackedBy: string }
): {
  indicatorCveLinks: IndicatorCveLink[];
  vulnerabilities: Vulnerability[];
  evidence: Evidence[];
} {
  let indicatorCveLinks = [...links];
  let vulnerabilities: Vulnerability[] = [];
  let evidence: Evidence[] = [];

  for (const link of links) {
    const indicator = indicators.find((i) => i.id === link.indicatorId);
    if (!indicator) continue;
    const result = linkCveToIndicatorInMemory(
      indicatorCveLinks,
      vulnerabilities,
      evidence,
      indicators,
      indicator,
      link.cveId,
      {
        trackedBy: options.trackedBy,
        observedAt: link.linkedAt,
        relationshipType: link.relationshipType,
        source: link.source,
        confidence: link.confidence,
        context: link.context,
        caseId: link.caseId,
        campaignId: link.campaignId,
        reportRef: link.reportRef,
      }
    );
    indicatorCveLinks = result.indicatorCveLinks;
    vulnerabilities = result.vulnerabilities;
    evidence = result.evidence;
  }

  return { indicatorCveLinks, vulnerabilities, evidence };
}

/** @deprecated Use buildTenantCveStateFromLinks — kept for tests migrating from tag-only bootstrap. */
export function buildVulnerabilitiesFromIndicators(
  indicators: Indicator[],
  options: { trackedBy: string }
): { vulnerabilities: Vulnerability[]; evidence: Evidence[]; indicatorCveLinks: IndicatorCveLink[] } {
  let indicatorCveLinks: IndicatorCveLink[] = [];
  let vulnerabilities: Vulnerability[] = [];
  let evidence: Evidence[] = [];
  for (const indicator of indicators) {
    const result = syncInferredCveLinksForIndicator(
      indicatorCveLinks,
      vulnerabilities,
      evidence,
      indicators,
      indicator,
      options
    );
    indicatorCveLinks = result.indicatorCveLinks;
    vulnerabilities = result.vulnerabilities;
    evidence = result.evidence;
  }
  return { vulnerabilities, evidence, indicatorCveLinks };
}
