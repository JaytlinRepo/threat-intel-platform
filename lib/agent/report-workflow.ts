import { buildIndicatorReport, type IndicatorReportRecord } from "@/lib/indicator-report";
import { buildIndicatorIntelProfile } from "@/lib/indicator-intel-profile";
import { buildIndicatorOpenContext } from "@/lib/indicator-open-context";
import { discoveredAssociationsForIndicator } from "@/lib/indicator-discoveries";
import { computeIndicatorVerdict } from "@/lib/indicator-verdict";
import {
  buildIndicatorSourceObservationRollup,
  computeIndicatorEnvironmentSeen,
  internalObservationTotal,
} from "@/lib/indicator-observations";
import { computeRelatedIndicators } from "@/lib/indicator-relations";
import { computeSourceAgreement } from "@/lib/source-agreement";
import { computeClusters } from "@/lib/clusters";
import type {
  Campaign,
  Case,
  ClusterDefinition,
  Evidence,
  Indicator,
  IntelligenceRequirement,
  Integration,
  Source,
  ThreatGroup,
  WorkspaceObservation,
} from "@/lib/types";

export interface IndicatorReportStoreSnapshot {
  indicators: Indicator[];
  evidence: Evidence[];
  sources: Source[];
  threatGroups: ThreatGroup[];
  campaigns: Campaign[];
  cases: Case[];
  clusterDefinitions: ClusterDefinition[];
  intelligenceRequirements: IntelligenceRequirement[];
  workspaceObservations: WorkspaceObservation[];
  integrations: Integration[];
  workspaceId?: string;
}

export function createIndicatorReportRecord(input: {
  indicatorId: string;
  actorId: string;
  actorName: string;
  state: IndicatorReportStoreSnapshot;
}): Omit<IndicatorReportRecord, "id"> | null {
  const indicator = input.state.indicators.find((i) => i.id === input.indicatorId);
  if (!indicator) return null;

  const sourcesMap = Object.fromEntries(input.state.sources.map((s) => [s.id, s]));
  const evidence = input.state.evidence.filter((e) => e.subjectId === input.indicatorId);
  const cases = input.state.cases.filter((c) => c.indicatorIds.includes(input.indicatorId));
  const verdict = computeIndicatorVerdict(indicator, evidence, sourcesMap, null);
  const memberClusters = computeClusters(
    input.state.indicators,
    input.state.evidence,
    sourcesMap,
    input.state.threatGroups,
    input.state.clusterDefinitions
  ).filter((c) => c.indicatorIds.includes(input.indicatorId));
  const discoveredAssociations = discoveredAssociationsForIndicator(
    input.indicatorId,
    input.state.indicators,
    input.state.evidence,
    sourcesMap,
    input.state.threatGroups
  );
  const sourceAgreement = computeSourceAgreement(input.indicatorId, input.state.evidence, sourcesMap);
  const related = computeRelatedIndicators(
    indicator,
    input.state.indicators,
    input.state.evidence,
    sourcesMap,
    input.state.threatGroups,
    input.state.clusterDefinitions
  );
  const openContext = buildIndicatorOpenContext({
    indicator,
    verdict,
    evidence,
    sources: sourcesMap,
    threatGroups: input.state.threatGroups,
    campaigns: input.state.campaigns,
    cases,
    memberClusters,
    discoveredAssociations,
    intelligenceRequirements: input.state.intelligenceRequirements,
    related,
    sourceAgreement,
  });
  const intelProfile = buildIndicatorIntelProfile({
    openContext,
    indicatorType: indicator.type,
    indicatorValue: indicator.value,
    enrichment: null,
  });
  const sourceObservationRollup = buildIndicatorSourceObservationRollup({
    indicatorId: input.indicatorId,
    indicator,
    evidence,
    sources: sourcesMap,
    workspaceObservations:
      input.state.workspaceObservations.length > 0 ? input.state.workspaceObservations : undefined,
    integrations: input.state.integrations.length > 0 ? input.state.integrations : undefined,
    workspaceId: input.state.workspaceId,
  });
  const internalObsTotal =
    internalObservationTotal(sourceObservationRollup) || indicator.internalObservationCount || 0;
  const environmentSeen = computeIndicatorEnvironmentSeen({
    indicatorId: input.indicatorId,
    indicator,
    evidence,
    sources: sourcesMap,
    workspaceObservations:
      input.state.workspaceObservations.length > 0 ? input.state.workspaceObservations : undefined,
    workspaceId: input.state.workspaceId,
  });

  const generatedAt = new Date().toISOString();
  const payload = buildIndicatorReport({
    indicator,
    verdict,
    intelProfile,
    threatGroups: input.state.threatGroups,
    campaigns: input.state.campaigns,
    environmentSeen,
    environmentScopeHubView: false,
    sourceObservationRollup,
    internalObsTotal,
    evidenceCount: evidence.length,
    generatedAt,
    reportSensitivity: indicator.sensitivity,
  });

  return {
    indicatorId: indicator.id,
    generatedAt,
    generatedBy: input.actorId,
    generatedByName: input.actorName,
    payload,
  };
}
