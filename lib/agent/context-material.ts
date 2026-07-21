import type { EntityKind } from "@/lib/entity-overlay-paths";
import { indicatorTabLabel, type IndicatorTab } from "@/lib/indicator-detail-tabs";
import { getCveSnapshot } from "@/lib/platform-feeds/registry";
import type { AgentContextEntity } from "./types";
import type { Case, ClusterDefinition, Disposition, Evidence, Indicator, IndicatorCveLink, Source, ThreatGroup, Vulnerability } from "@/lib/types";
import { linksForIndicator, linksForVulnerability } from "@/lib/vulnerabilities/cve-links";
import { buildCveLinkAiDirection, cveLinkSummaryForAgent } from "@/lib/vulnerabilities/cve-link-guidance";

export interface AgentContextMaterial {
  indicators: Array<Pick<Indicator, "id" | "type" | "value" | "state" | "activityClass" | "tags">>;
  vulnerabilities: Array<Pick<Vulnerability, "id" | "cveId" | "description" | "tags" | "groundings">>;
  indicatorCveLinks: IndicatorCveLink[];
  cases: Array<Pick<Case, "id" | "title" | "status" | "severity" | "indicatorIds">>;
  threatGroups: Array<Pick<ThreatGroup, "id" | "canonicalName" | "aliases">>;
  clusterDefinitions: Array<Pick<ClusterDefinition, "id" | "name">>;
  /** Enterprise inventory scoring + environment replies (never passed on analyst_ide). */
  evidence?: Evidence[];
  sources?: Record<string, Source>;
  dispositions?: Disposition[];
}

export interface AgentFocusMaterial {
  kind: EntityKind | "case";
  id: string;
  headline: string;
  detail?: string;
  /** Natural phrase for replies, e.g. "this IP (203.0.113.50)" */
  referAs: string;
}

function indicatorHeadline(indicator: AgentContextMaterial["indicators"][number]): string {
  const typeLabel = indicator.type.replace(/_/g, " ");
  return `${typeLabel} **${indicator.value}**`;
}

function clusterLabel(id: string, material: AgentContextMaterial): string {
  const saved = material.clusterDefinitions.find((c) => c.id === id);
  if (saved) return saved.name;
  const attrMatch = id.match(/^cluster_attr_(.+)$/);
  if (attrMatch) {
    const tg = material.threatGroups.find((g) => g.id === attrMatch[1]);
    if (tg) return `${tg.canonicalName} attribution cluster`;
  }
  return id.replace(/^cluster_/, "cluster ").replace(/_/g, " ");
}

function vulnerabilityDetail(cveId: string, vuln?: AgentContextMaterial["vulnerabilities"][number]): string {
  const snapshot = getCveSnapshot(cveId);
  const grounding = vuln?.groundings?.[0]?.label;
  const parts = [
    grounding ? `customer: ${grounding}` : null,
    snapshot?.kev ? "CISA KEV" : null,
    snapshot?.epss ? `EPSS ${(snapshot.epss.epss * 100).toFixed(0)}%` : null,
    snapshot?.nvd?.cvssV3Severity ?? null,
    vuln?.tags?.slice(0, 2).join(", ") || null,
  ].filter(Boolean);
  return parts.join(" · ");
}

export function resolveFocusMaterial(
  focus: AgentContextEntity,
  material: AgentContextMaterial
): AgentFocusMaterial {
  if (focus.kind === "indicator") {
    const indicator = material.indicators.find((i) => i.id === focus.id);
    const cveLinks = linksForIndicator(material.indicatorCveLinks ?? [], focus.id);
    if (indicator) {
      const tags = indicator.tags?.slice(0, 3).join(", ");
      const cveLine =
        cveLinks.length > 0
          ? cveLinks
              .map((link) => {
                const dir = buildCveLinkAiDirection(link);
                return `${link.cveId} (${dir.relationshipLabel})`;
              })
              .join(", ")
          : null;
      return {
        kind: "indicator",
        id: focus.id,
        headline: indicatorHeadline(indicator),
        detail: [indicator.state, indicator.activityClass, cveLine ? `CVE links: ${cveLine}` : null, tags ? `tags: ${tags}` : null]
          .filter(Boolean)
          .join(" · "),
        referAs: `this ${indicator.type === "ip" ? "IP" : indicator.type.replace(/_/g, " ")} (**${indicator.value}**)`,
      };
    }
    return {
      kind: "indicator",
      id: focus.id,
      headline: `indicator **${focus.id}**`,
      referAs: `indicator **${focus.id}**`,
    };
  }

  if (focus.kind === "vulnerability") {
    const vuln = material.vulnerabilities.find((v) => v.id === focus.id);
    const cveId = vuln?.cveId ?? focus.id;
    const links = vuln
      ? linksForVulnerability(material.indicatorCveLinks ?? [], vuln)
      : (material.indicatorCveLinks ?? []).filter((l) => l.cveId === cveId);
    const direction =
      links[0] &&
      material.indicators.find((i) => i.id === links[0]!.indicatorId) &&
      cveLinkSummaryForAgent(
        links[0]!,
        (() => {
          const ind = material.indicators.find((i) => i.id === links[0]!.indicatorId);
          return ind ? `${ind.type} ${ind.value}` : links[0]!.indicatorId;
        })()
      );
    return {
      kind: "vulnerability",
      id: focus.id,
      headline: `vulnerability **${cveId}**`,
      detail: direction || vulnerabilityDetail(cveId, vuln) || vuln?.description?.slice(0, 100),
      referAs: `this vulnerability (**${cveId}**)`,
    };
  }

  if (focus.kind === "threat_group") {
    const group = material.threatGroups.find((g) => g.id === focus.id);
    const name = group?.canonicalName ?? focus.id;
    return {
      kind: "threat_group",
      id: focus.id,
      headline: `threat actor **${name}**`,
      detail: group?.aliases?.slice(0, 2).join(", "),
      referAs: `threat actor **${name}**`,
    };
  }

  const name = clusterLabel(focus.id, material);
  return {
    kind: "cluster",
    id: focus.id,
    headline: `cluster **${name}**`,
    referAs: `cluster **${name}**`,
  };
}

export function resolveCaseMaterial(
  caseId: string,
  material: AgentContextMaterial
): AgentFocusMaterial | undefined {
  const record = material.cases.find((c) => c.id === caseId);
  if (!record) return undefined;
  const indicatorCount = record.indicatorIds.length;
  return {
    kind: "case",
    id: caseId,
    headline: `case **${record.title}**`,
    detail: `${record.status} · ${record.severity}${indicatorCount ? ` · ${indicatorCount} indicators` : ""}`,
    referAs: `this case (**${record.title}**)`,
  };
}

export function referToContext(input: {
  focusMaterial?: AgentFocusMaterial;
  caseMaterial?: AgentFocusMaterial;
  indicatorTab?: IndicatorTab;
}): string | null {
  const material = input.focusMaterial ?? input.caseMaterial;
  if (!material) return null;
  const tabSuffix = input.indicatorTab
    ? ` on the **${indicatorTabLabel(input.indicatorTab)}** tab`
    : "";
  return `${material.referAs}${tabSuffix}`;
}
