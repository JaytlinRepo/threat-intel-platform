"use client";

import { useMemo } from "react";
import { useStore, useEvidenceFor, useSourcesMap } from "@/lib/store";
import { computeIndicatorVerdict } from "@/lib/indicator-verdict";
import { computeClusters } from "@/lib/clusters";
import { computeObservationTimeline } from "@/lib/indicator-activity";
import {
  buildIndicatorSourceObservationRollup,
  computeIndicatorEnvironmentSeen,
  internalObservationTotal,
  type IndicatorEnvironmentSeen,
} from "@/lib/indicator-observations";
import {
  buildIndicatorInsightsMetrics,
  type IndicatorInsightsMetrics,
} from "@/lib/indicator-insights";
import { computeSourceAgreement } from "@/lib/source-agreement";
import { computeRelatedIndicators } from "@/lib/indicator-relations";
import { buildIndicatorOpenContext } from "@/lib/indicator-open-context";
import { buildIndicatorIntelProfile } from "@/lib/indicator-intel-profile";
import { discoveredAssociationsForIndicator } from "@/lib/indicator-discoveries";
import {
  virustotalContextFromEvidence,
  virustotalContextFromEnrichment,
} from "@/lib/enrichment/virustotal-display";
import {
  abuseipdbContextFromEvidence,
  abuseipdbContextFromEnrichment,
} from "@/lib/enrichment/abuseipdb-display";
import { useIndicatorEnrichment } from "@/lib/enrichment/use-indicator-enrichment";
import { eventsAboutIndicator } from "@/lib/events";
import {
  canViewPartnerRollup,
  getParticipantWorkspaces,
  observationForUserWorkspace,
  rollupPartnerObservations,
} from "@/lib/consortium-hub";
import { showSplunkQueryTab } from "@/lib/integrations/splunk-tab-visibility";
import { INDICATOR_TABS } from "@/lib/indicator-detail-tabs";
import type { IndicatorIntelProfile } from "@/lib/indicator-intel-profile";
import type { RelatedIndicators } from "@/lib/indicator-relations";
import type { SourceObservationRow } from "@/lib/indicator-observations";
import type { PartnerObservationRollup } from "@/lib/consortium-hub";
import type { AbuseIPDBIndicatorContext } from "@/lib/connectors/abuseipdb-types";
import type { VirusTotalIndicatorContext } from "@/lib/enrichment/virustotal-display";
import type { ComputedCluster } from "@/lib/clusters";
import type {
  Campaign,
  Case,
  Disposition,
  PlatformEvent,
  Evidence,
  Indicator,
  IntelligenceRequirement,
  Integration,
  Source,
  ThreatGroup,
  User,
  Verdict,
  WorkspaceObservation,
} from "@/lib/types";
import type { IndicatorOpenContext } from "@/lib/indicator-open-context";
import type { SourceAgreement } from "@/lib/source-agreement";

export type IndicatorDetailContextReady = {
  ready: true;
  indicator: Indicator;
  verdict: Verdict;
  openContext: IndicatorOpenContext;
  intelProfile: IndicatorIntelProfile;
  user: User;
  evidence: Evidence[];
  sources: Record<string, Source>;
  dispositions: Disposition[];
  cases: Case[];
  indicatorEvents: PlatformEvent[];
  observationTimeline: number[];
  totalObservations: number;
  memberClusters: ComputedCluster[];
  discoveredAssociations: ComputedCluster[];
  sourceAgreement: SourceAgreement;
  related: RelatedIndicators | null;
  enrichment: ReturnType<typeof useIndicatorEnrichment>;
  virustotalContext: VirusTotalIndicatorContext | null;
  abuseipdbContext: AbuseIPDBIndicatorContext | null;
  hubView: boolean;
  hubRollup: PartnerObservationRollup | null;
  localObs: ReturnType<typeof observationForUserWorkspace>;
  showPartnerSection: boolean;
  sourceObservationRollup: SourceObservationRow[];
  internalObsTotal: number;
  environmentSeen: IndicatorEnvironmentSeen;
  insights: IndicatorInsightsMetrics;
  hasSplunkTab: boolean;
  visibleTabs: typeof INDICATOR_TABS;
  groups: ThreatGroup[];
  campaigns: Campaign[];
  indicators: Indicator[];
  allEvidence: Evidence[];
  intelligenceRequirements: IntelligenceRequirement[];
  integrations: Integration[];
  workspaceObservations: WorkspaceObservation[];
};

export type IndicatorDetailContext =
  | { ready: false }
  | IndicatorDetailContextReady;

export function useIndicatorDetailContext(id: string): IndicatorDetailContext {
  const indicators = useStore((s) => s.indicators);
  const allDispositions = useStore((s) => s.dispositions);
  const allCases = useStore((s) => s.cases);
  const users = useStore((s) => s.users);
  const currentUserId = useStore((s) => s.currentUserId);
  const groups = useStore((s) => s.threatGroups);
  const clusterDefinitions = useStore((s) => s.clusterDefinitions);
  const campaigns = useStore((s) => s.campaigns);
  const allEvents = useStore((s) => s.events);
  const allEvidence = useStore((s) => s.evidence);
  const tenantFeatures = useStore((s) => s.tenantFeatures);
  const workspaces = useStore((s) => s.workspaces);
  const integrations = useStore((s) => s.integrations);
  const workspaceObservations = useStore((s) => s.workspaceObservations);
  const intelligenceRequirements = useStore((s) => s.intelligenceRequirements);

  const indicator = useMemo(() => indicators.find((i) => i.id === id), [indicators, id]);
  const dispositions = useMemo(
    () => allDispositions.filter((d) => d.indicatorId === id),
    [allDispositions, id]
  );
  const cases = useMemo(() => {
    const valueNeedle = indicator?.value?.trim().toLowerCase() ?? "";
    return allCases.filter((c) => {
      if (c.indicatorIds.includes(id)) return true;
      if (
        valueNeedle &&
        c.indicatorIds.some((caseIndicatorId) => {
          const peer = indicators.find((i) => i.id === caseIndicatorId);
          return peer?.value.trim().toLowerCase() === valueNeedle;
        })
      ) {
        return true;
      }
      if (valueNeedle && c.title.toLowerCase().includes(valueNeedle)) return true;
      return false;
    });
  }, [allCases, id, indicator?.value, indicators]);
  const user = useMemo(
    () => users.find((u) => u.id === currentUserId),
    [users, currentUserId]
  );
  const indicatorEvents = useMemo(
    () => eventsAboutIndicator(allEvents, id),
    [allEvents, id]
  );

  const evidence = useEvidenceFor(id);
  const sources = useSourcesMap();

  const observationTimeline = useMemo(
    () => computeObservationTimeline(id, allEvidence),
    [id, allEvidence]
  );
  const totalObservations = useMemo(
    () => observationTimeline.reduce((a, b) => a + b, 0),
    [observationTimeline]
  );

  // Computed once and shared — memberClusters, discoveredAssociations, and
  // related (sameCluster) all derive from the same cluster set instead of
  // each triggering their own computeClusters() pass over the tenant corpus.
  const clusters = useMemo(
    () => computeClusters(indicators, allEvidence, sources, groups, clusterDefinitions),
    [indicators, allEvidence, sources, groups, clusterDefinitions]
  );

  const memberClusters = useMemo(() => {
    if (!indicators.find((i) => i.id === id)) return [];
    return clusters.filter((c) => c.indicatorIds.includes(id));
  }, [clusters, indicators, id]);

  const discoveredAssociations = useMemo(
    () => discoveredAssociationsForIndicator(id, indicators, allEvidence, sources, groups, clusters),
    [id, indicators, allEvidence, sources, groups, clusters]
  );

  const sourceAgreement = useMemo(
    () => computeSourceAgreement(id, allEvidence, sources),
    [id, allEvidence, sources]
  );

  const related = useMemo(() => {
    const ref = indicators.find((i) => i.id === id);
    if (!ref) return null;
    return computeRelatedIndicators(
      ref,
      indicators,
      allEvidence,
      sources,
      groups,
      clusterDefinitions,
      clusters
    );
  }, [id, indicators, allEvidence, sources, groups, clusterDefinitions, clusters]);

  const enrichment = useIndicatorEnrichment(indicator);

  const virustotalContext = useMemo(() => {
    if (!indicator) return null;
    const fromEvidence = virustotalContextFromEvidence(
      id,
      indicator.value,
      evidence,
      indicators
    );
    if (fromEvidence) return fromEvidence;
    return virustotalContextFromEnrichment(enrichment.lastResult, indicators);
  }, [id, indicator, evidence, indicators, enrichment.lastResult]);

  const abuseipdbContext = useMemo(() => {
    if (!indicator || indicator.type !== "ip") return null;
    const fromEvidence = abuseipdbContextFromEvidence(id, evidence);
    if (fromEvidence) return fromEvidence;
    return abuseipdbContextFromEnrichment(enrichment.lastResult);
  }, [id, indicator, evidence, enrichment.lastResult]);

  const hubView = Boolean(user && canViewPartnerRollup(user, tenantFeatures));
  const participantWorkspaces = useMemo(
    () =>
      getParticipantWorkspaces({
        workspaces,
        workspaceObservations,
        integrations,
      }),
    [workspaces, workspaceObservations, integrations]
  );
  const integrationWorkspaceIds = useMemo(
    () =>
      integrations
        .map((i) => i.workspaceId)
        .filter((wsId): wsId is string => Boolean(wsId)),
    [integrations]
  );
  const hubRollup = useMemo(() => {
    if (!indicator || !hubView) return null;
    return rollupPartnerObservations(
      indicator,
      workspaceObservations,
      participantWorkspaces,
      { integrationWorkspaceIds }
    );
  }, [
    indicator,
    hubView,
    workspaceObservations,
    participantWorkspaces,
    integrationWorkspaceIds,
  ]);
  const localObs = useMemo(() => {
    if (!indicator || !user) return undefined;
    return observationForUserWorkspace(indicator, workspaceObservations, user.workspaceId);
  }, [indicator, workspaceObservations, user]);
  const showPartnerSection =
    tenantFeatures.consortiumHub && (hubView || Boolean(localObs));

  const sourceObservationRollup = useMemo(() => {
    if (!indicator) return [];
    return buildIndicatorSourceObservationRollup({
      indicatorId: id,
      indicator,
      evidence,
      sources,
      workspaceObservations:
        workspaceObservations.length > 0 ? workspaceObservations : undefined,
      integrations: integrations.length > 0 ? integrations : undefined,
      workspaceId: hubView ? undefined : user?.workspaceId,
    });
  }, [
    id,
    indicator,
    evidence,
    sources,
    workspaceObservations,
    integrations,
    hubView,
    user?.workspaceId,
  ]);

  const internalObsTotal = useMemo(() => {
    const fromRollup = internalObservationTotal(sourceObservationRollup);
    if (fromRollup > 0) return fromRollup;
    return indicator?.internalObservationCount ?? 0;
  }, [sourceObservationRollup, indicator?.internalObservationCount]);

  const environmentSeen = useMemo(() => {
    if (!indicator) {
      return { inEnvironment: false, firstSeenAt: undefined, lastSeenAt: undefined };
    }
    return computeIndicatorEnvironmentSeen({
      indicatorId: id,
      indicator,
      evidence,
      sources,
      workspaceObservations:
        workspaceObservations.length > 0 ? workspaceObservations : undefined,
      workspaceId: hubView ? undefined : user?.workspaceId,
    });
  }, [
    id,
    indicator,
    evidence,
    sources,
    workspaceObservations,
    hubView,
    user?.workspaceId,
  ]);

  const verdict = useMemo(() => {
    if (!indicator) return null;
    return computeIndicatorVerdict(indicator, evidence, sources, enrichment.lastResult);
  }, [indicator, evidence, sources, enrichment.lastResult]);

  const openContext = useMemo(() => {
    if (!indicator || !verdict) return null;
    return buildIndicatorOpenContext({
      indicator,
      verdict,
      evidence,
      sources,
      threatGroups: groups,
      campaigns,
      cases,
      memberClusters,
      discoveredAssociations,
      intelligenceRequirements,
      related,
      sourceAgreement,
    });
  }, [
    indicator,
    verdict,
    evidence,
    sources,
    groups,
    campaigns,
    cases,
    memberClusters,
    discoveredAssociations,
    intelligenceRequirements,
    related,
    sourceAgreement,
  ]);

  const intelProfile = useMemo(() => {
    if (!indicator || !openContext) return null;
    return buildIndicatorIntelProfile({
      openContext,
      indicatorType: indicator.type,
      indicatorValue: indicator.value,
      enrichment: enrichment.lastResult,
      enrichmentLoading: enrichment.loading,
      virustotalContext,
      abuseipdbContext,
    });
  }, [
    indicator,
    openContext,
    enrichment.lastResult,
    enrichment.loading,
    virustotalContext,
    abuseipdbContext,
  ]);

  const hasSplunkTab = user ? showSplunkQueryTab(user.role, integrations) : false;
  const visibleTabs = useMemo(
    () => INDICATOR_TABS.filter((tab) => tab.id !== "splunk" || hasSplunkTab),
    [hasSplunkTab]
  );

  const insights = useMemo(() => {
    if (!indicator || !verdict) {
      return null;
    }
    return buildIndicatorInsightsMetrics({
      indicatorId: id,
      evidence,
      dispositions,
      observationTimeline,
      environmentSeen,
      verdict,
      totalObservations,
    });
  }, [
    id,
    indicator,
    verdict,
    evidence,
    dispositions,
    observationTimeline,
    environmentSeen,
    totalObservations,
  ]);

  if (!indicator || !verdict || !openContext || !intelProfile || !user || !insights) {
    return { ready: false };
  }

  return {
    ready: true,
    indicator,
    verdict,
    openContext,
    intelProfile,
    user,
    evidence,
    sources,
    dispositions,
    cases,
    indicatorEvents,
    observationTimeline,
    totalObservations,
    memberClusters,
    discoveredAssociations,
    sourceAgreement,
    related,
    enrichment,
    virustotalContext,
    abuseipdbContext,
    hubView,
    hubRollup,
    localObs,
    showPartnerSection,
    sourceObservationRollup,
    internalObsTotal,
    environmentSeen,
    insights,
    hasSplunkTab,
    visibleTabs,
    groups,
    campaigns,
    indicators,
    allEvidence,
    intelligenceRequirements,
    integrations,
    workspaceObservations,
  };
}
