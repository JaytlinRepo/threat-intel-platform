import { computeClusters, type ComputedCluster } from "./clusters";
import type { Evidence, Indicator, Source, ThreatGroup } from "./types";

/** Emergent association clusters that include this indicator. */
export function discoveredAssociationsForIndicator(
  indicatorId: string,
  indicators: Indicator[],
  evidence: Evidence[],
  sources: Record<string, Source>,
  threatGroups: ThreatGroup[] = [],
  /** Pass the caller's own `computeClusters()` result to avoid recomputing it
   *  when several consumers derive from the same cluster set. */
  precomputedClusters?: ComputedCluster[]
): ComputedCluster[] {
  const clusters =
    precomputedClusters ?? computeClusters(indicators, evidence, sources, threatGroups);
  return clusters.filter(
    (c) => c.kind === "emergent" && c.indicatorIds.includes(indicatorId)
  );
}

/** Peer indicators in the same emergent discovery (excluding self). */
export function discoveredPeers(
  cluster: ComputedCluster,
  indicatorId: string,
  indicators: Indicator[]
): Indicator[] {
  return cluster.indicatorIds
    .filter((id) => id !== indicatorId)
    .map((id) => indicators.find((i) => i.id === id))
    .filter((i): i is Indicator => i != null);
}
