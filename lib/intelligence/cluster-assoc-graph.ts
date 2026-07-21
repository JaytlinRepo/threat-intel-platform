/**
 * Map an enterprise ComputedCluster into the AssocGraph shape used by the
 * shared 3D force-graph view (Lookup atom / enterprise cluster).
 */

import {
  assocNodeId,
  type AssocGraph,
  type AssocGraphLink,
  type AssocGraphNode,
} from "@/lib/ide/lookup-association-graph";
import type { Indicator, IndicatorType } from "@/lib/types";

/** Soft cap so dense clusters stay interactive in WebGL. */
export const MAX_CLUSTER_ASSOC_MEMBERS = 48;

export interface ClusterAssocInput {
  id: string;
  label: string;
  bridge: string;
  indicatorIds: string[];
}

function dominantIndicatorType(members: Indicator[]): IndicatorType {
  const counts = new Map<IndicatorType, number>();
  for (const member of members) {
    counts.set(member.type, (counts.get(member.type) ?? 0) + 1);
  }
  let best: IndicatorType = "domain";
  let bestCount = 0;
  for (const [type, count] of counts) {
    if (count > bestCount) {
      best = type;
      bestCount = count;
    }
  }
  return best;
}

/**
 * Star topology: cluster bridge as center, member indicators as peers.
 * Extra members beyond the cap are omitted (callers can surface the total).
 */
export function buildClusterAssocGraph(
  cluster: ClusterAssocInput,
  indicators: Indicator[]
): AssocGraph {
  const members = cluster.indicatorIds
    .map((memberId) => indicators.find((indicator) => indicator.id === memberId))
    .filter((indicator): indicator is Indicator => Boolean(indicator));

  const visible = members.slice(0, MAX_CLUSTER_ASSOC_MEMBERS);
  const centerType = dominantIndicatorType(visible.length > 0 ? visible : members);
  const centerId = `cluster:${cluster.id}`;

  const nodes: AssocGraphNode[] = [
    {
      id: centerId,
      value: cluster.label,
      type: centerType,
      kind: "center",
      severity: null,
      relation: cluster.bridge,
    },
  ];
  const links: AssocGraphLink[] = [];
  const seen = new Set<string>([centerId]);

  for (const member of visible) {
    const id = assocNodeId(member.type, member.value);
    if (seen.has(id)) continue;
    seen.add(id);
    nodes.push({
      id,
      value: member.value,
      type: member.type,
      kind: "peer",
      relation: cluster.bridge,
      entityId: member.id,
    });
    links.push({
      source: centerId,
      target: id,
      label: cluster.bridge,
    });
  }

  return { nodes, links };
}
