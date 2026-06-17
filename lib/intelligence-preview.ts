// Intelligence preview — sample threat groups, indicators, evidence, IRs, and
// cluster rules so the /intelligence section is explorable on a fresh tenant
// without loading the full demo dataset.

import {
  seedCampaigns,
  seedClusterDefinitions,
  seedEvidence,
  seedIndicators,
  seedIRs,
  seedThreatGroups,
} from "./seed";
import type {
  Campaign,
  ClusterDefinition,
  Evidence,
  Indicator,
  IntelligenceRequirement,
  ThreatGroup,
} from "./types";

export interface IntelligencePreviewBundle {
  threatGroups: ThreatGroup[];
  campaigns: Campaign[];
  indicators: Indicator[];
  evidence: Evidence[];
  intelligenceRequirements: IntelligenceRequirement[];
  clusterDefinitions: ClusterDefinition[];
}

export const INTELLIGENCE_PREVIEW: IntelligencePreviewBundle = {
  threatGroups: seedThreatGroups,
  campaigns: seedCampaigns,
  indicators: seedIndicators,
  evidence: seedEvidence,
  intelligenceRequirements: seedIRs,
  clusterDefinitions: seedClusterDefinitions,
};

export function isIntelligenceSurfaceEmpty(snapshot: {
  threatGroups: unknown[];
  indicators: unknown[];
}): boolean {
  return snapshot.threatGroups.length === 0 && snapshot.indicators.length === 0;
}
