// Collection plan: roll every requirement's coverage gaps into one prioritized
// recommendation — "here's what to add to close your biggest intelligence blind
// spots, ranked by impact." The command-center payoff of requirement coverage.

import type { IntegrationKind, IntelligenceRequirement } from "./types";
import {
  COLLECTION_ARCHETYPES,
  recommendCoverageForRequirement,
  type CollectionArchetype,
} from "./requirement-coverage";

const PRIORITY_WEIGHT: Record<IntelligenceRequirement["priority"], number> = {
  p0: 3,
  p1: 2,
  p2: 1,
};

export interface BlockedRequirement {
  id: string;
  pir: string;
  priority: IntelligenceRequirement["priority"];
}

export interface CollectionRecommendation {
  archetype: CollectionArchetype;
  label: string;
  remedy: string;
  /** True = a connector exists (go connect it); false = no source yet (source it). */
  connectorAvailable: boolean;
  blockedRequirements: BlockedRequirement[];
  /** Priority-weighted impact of closing this gap (P0=3, P1=2, P2=1, summed). */
  impactScore: number;
}

export interface CollectionPlan {
  recommendations: CollectionRecommendation[];
  requirementsTotal: number;
  requirementsFullyCovered: number;
}

export function buildCollectionPlan(input: {
  requirements: readonly IntelligenceRequirement[];
  availableKinds: readonly IntegrationKind[];
}): CollectionPlan {
  const byArchetype = new Map<CollectionArchetype, BlockedRequirement[]>();
  let fullyCovered = 0;

  for (const requirement of input.requirements) {
    const coverage = recommendCoverageForRequirement({
      requirement,
      availableKinds: input.availableKinds,
    });
    if (coverage.fullyCovered) fullyCovered++;
    for (const gap of coverage.gaps) {
      const list = byArchetype.get(gap.archetype) ?? [];
      list.push({ id: requirement.id, pir: requirement.pir, priority: requirement.priority });
      byArchetype.set(gap.archetype, list);
    }
  }

  const recommendations: CollectionRecommendation[] = [...byArchetype.entries()].map(
    ([archetype, blockedRequirements]) => {
      const spec = COLLECTION_ARCHETYPES[archetype];
      return {
        archetype,
        label: spec.label,
        remedy: spec.remedy,
        connectorAvailable: spec.connectorKinds.length > 0,
        blockedRequirements,
        impactScore: blockedRequirements.reduce(
          (sum, requirement) => sum + PRIORITY_WEIGHT[requirement.priority],
          0
        ),
      };
    }
  );

  // Highest impact first; break ties by number of requirements blocked.
  recommendations.sort(
    (a, b) =>
      b.impactScore - a.impactScore ||
      b.blockedRequirements.length - a.blockedRequirements.length
  );

  return {
    recommendations,
    requirementsTotal: input.requirements.length,
    requirementsFullyCovered: fullyCovered,
  };
}
