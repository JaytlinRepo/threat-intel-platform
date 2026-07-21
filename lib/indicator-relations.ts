// Related indicators — "show me other indicators in the analyst's tenant that
// share something meaningful with this one." Three kinds of relation: same
// threat-group attribution, same campaign, same cluster.
//
// All inputs come from the tenant-scoped store (indicators, evidence, sources,
// threatGroups). The helper never reaches across tenants — caller is
// responsible for passing only the tenant's data, same as every other
// computation in the prototype.
//
// Pure aggregation. No store reads, no side effects.

import { computeClusters, type ComputedCluster } from "./clusters";
import type { ClusterDefinition, Evidence, Indicator, Source, ThreatGroup } from "./types";

export interface RelatedIndicators {
  sameThreatGroup: Indicator[];
  sameCampaign: Indicator[];
  sameCluster: Indicator[];
  /** Distinct count across all three buckets (de-duplicated by indicator id),
   *  for the inline "related: N" header. */
  totalDistinct: number;
}

export function computeRelatedIndicators(
  indicator: Indicator,
  allIndicators: Indicator[],
  evidence: Evidence[],
  sourcesById: Record<string, Source>,
  threatGroups: ThreatGroup[],
  clusterDefinitions: ClusterDefinition[] = [],
  /** Pass the caller's own `computeClusters()` result to avoid recomputing it
   *  when several consumers derive from the same cluster set. */
  precomputedClusters?: ComputedCluster[]
): RelatedIndicators {
  const others = allIndicators.filter((i) => i.id !== indicator.id);

  // Same threat group — any overlap in attribution.
  const sameThreatGroup =
    indicator.threatGroupIds.length === 0
      ? []
      : others.filter((i) =>
          i.threatGroupIds.some((g) => indicator.threatGroupIds.includes(g))
        );

  // Same campaign — any overlap in campaign association.
  const sameCampaign =
    indicator.campaignIds.length === 0
      ? []
      : others.filter((i) =>
          i.campaignIds.some((c) => indicator.campaignIds.includes(c))
        );

  // Same cluster — any indicator that lands in at least one cluster the
  // subject indicator is also in. Clusters are computed (not stored), so we
  // do it here on the same input set unless the caller already has one.
  const clusters =
    precomputedClusters ??
    computeClusters(allIndicators, evidence, sourcesById, threatGroups, clusterDefinitions);
  const subjectClusterIds = clusters
    .filter((c) => c.indicatorIds.includes(indicator.id))
    .map((c) => c.id);
  const peerIdsInSubjectClusters = new Set<string>();
  for (const c of clusters) {
    if (!subjectClusterIds.includes(c.id)) continue;
    for (const id of c.indicatorIds) {
      if (id !== indicator.id) peerIdsInSubjectClusters.add(id);
    }
  }
  const sameCluster = others.filter((i) => peerIdsInSubjectClusters.has(i.id));

  // Distinct count across all three (avoid double-counting peers that show
  // up in multiple buckets — common for actor-attributed indicators).
  const distinct = new Set<string>();
  for (const i of sameThreatGroup) distinct.add(i.id);
  for (const i of sameCampaign) distinct.add(i.id);
  for (const i of sameCluster) distinct.add(i.id);

  return {
    sameThreatGroup,
    sameCampaign,
    sameCluster,
    totalDistinct: distinct.size,
  };
}
