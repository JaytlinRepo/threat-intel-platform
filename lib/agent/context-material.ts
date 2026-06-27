import type { EntityKind } from "@/lib/entity-overlay-paths";
import { indicatorTabLabel, type IndicatorTab } from "@/lib/indicator-detail-tabs";
import type { AgentContextEntity } from "./types";
import type { Case, ClusterDefinition, Indicator, ThreatGroup } from "@/lib/types";

export interface AgentContextMaterial {
  indicators: Array<Pick<Indicator, "id" | "type" | "value" | "state" | "activityClass" | "tags">>;
  cases: Array<Pick<Case, "id" | "title" | "status" | "severity" | "indicatorIds">>;
  threatGroups: Array<Pick<ThreatGroup, "id" | "canonicalName" | "aliases">>;
  clusterDefinitions: Array<Pick<ClusterDefinition, "id" | "name">>;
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

export function resolveFocusMaterial(
  focus: AgentContextEntity,
  material: AgentContextMaterial
): AgentFocusMaterial {
  if (focus.kind === "indicator") {
    const indicator = material.indicators.find((i) => i.id === focus.id);
    if (indicator) {
      const tags = indicator.tags?.slice(0, 3).join(", ");
      return {
        kind: "indicator",
        id: focus.id,
        headline: indicatorHeadline(indicator),
        detail: [indicator.state, indicator.activityClass, tags ? `tags: ${tags}` : null]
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
