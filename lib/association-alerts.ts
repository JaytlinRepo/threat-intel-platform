// Proactive association alerts — surfaces non-obvious links from discovery engine.

import { discoverAssociations, type DiscoveredAssociation } from "./cluster-discovery";
import type { Evidence, Indicator, Source } from "./types";

export interface AssociationAlert {
  id: string;
  headline: string;
  bridge: string;
  discoveryScore: number;
  indicatorIds: string[];
  novelty: DiscoveredAssociation["novelty"];
  /** Workbench groups deep-link with first indicator selected. */
  href: string;
}

export function buildAssociationAlerts(
  indicators: Indicator[],
  evidence: Evidence[],
  sources: Record<string, Source>,
  opts?: { minScore?: number; limit?: number }
): AssociationAlert[] {
  const minScore = opts?.minScore ?? 0.55;
  const limit = opts?.limit ?? 3;

  return discoverAssociations(indicators, evidence, sources)
    .filter((d) => d.discoveryScore >= minScore && d.indicatorIds.length >= 2)
    .slice(0, limit)
    .map((d) => ({
      id: d.id,
      headline: d.label,
      bridge: d.bridge,
      discoveryScore: d.discoveryScore,
      indicatorIds: d.indicatorIds,
      novelty: d.novelty,
      href: `/workbench/indicators?selected=${encodeURIComponent(d.indicatorIds[0]!)}`,
    }));
}

export function alertNoveltyLabel(novelty: DiscoveredAssociation["novelty"]): string {
  switch (novelty) {
    case "graph_path":
      return "Hidden graph path";
    case "campaign_choreography":
      return "Campaign choreography";
    case "composite_weak_signals":
      return "Composite weak signals";
    case "cross_dimension":
      return "Cross-dimension convergence";
    default:
      return "Discovered association";
  }
}
