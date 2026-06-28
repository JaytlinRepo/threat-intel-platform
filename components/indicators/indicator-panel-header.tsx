"use client";

import { useMemo } from "react";
import { IndicatorDetailHero } from "@/components/indicators/indicator-detail-hero";
import { IndicatorIntelSynthesis } from "@/components/indicators/indicator-intel-synthesis";
import { IndicatorRecommendationCard } from "@/components/indicators/indicator-recommendation-card";
import { IndicatorThreatActorSection } from "@/components/indicators/indicator-threat-actor-section";
import { IndicatorSnapshotStrip } from "@/components/indicators/indicator-snapshot-strip";
import { useIndicatorPanelBrief } from "@/components/indicators/use-indicator-panel-brief";
import { useStore } from "@/lib/store";
import { buildIndicatorDecisionRecord } from "@/lib/indicator-decision-record";
import { matchingIRs } from "@/lib/ir-match";
import type { IndicatorThreatActorContext } from "@/lib/indicator-threat-actor-context";
import type { IndicatorEnvironmentSeen } from "@/lib/indicator-observations";
import type { IndicatorIntelProfile } from "@/lib/indicator-intel-profile";
import { buildIndicatorTraits } from "@/lib/indicator-traits";
import type { AbuseIPDBIndicatorContext } from "@/lib/connectors/abuseipdb-types";
import type { VirusTotalIndicatorContext } from "@/lib/enrichment/virustotal-display";
import type { RelatedIndicators } from "@/lib/indicator-relations";
import type { SourceAgreement } from "@/lib/source-agreement";
import type { Case, Evidence, Indicator, IntelligenceRequirement, Source, User, Verdict } from "@/lib/types";

export function IndicatorPanelHeader({
  indicator,
  verdict,
  intelProfile,
  evidence,
  sources,
  cases,
  sourceAgreement,
  submitter,
  internalObsTotal,
  totalObservations,
  canPromote,
  canDeprecate,
  isOverlay,
  currentUserId,
  onPromote,
  onDeprecate,
  onNavigateEvidence,
  tagsReadOnly,
  onTagsSave,
  virustotalContext,
  abuseipdbContext,
  memberClusterCount,
  discoveredAssociationCount,
  related,
  intelligenceRequirements,
  threatActorContext,
  onNavigateIntel,
  environmentSeen,
  environmentScopeHubView,
  onGenerateReport,
}: {
  indicator: Indicator;
  verdict: Verdict;
  intelProfile: IndicatorIntelProfile;
  evidence: Evidence[];
  sources: Record<string, Source>;
  cases: Case[];
  sourceAgreement: SourceAgreement;
  submitter?: User;
  internalObsTotal: number;
  totalObservations: number;
  canPromote: boolean;
  canDeprecate: boolean;
  isOverlay: boolean;
  currentUserId: string;
  onPromote: () => void;
  onDeprecate: () => void;
  onNavigateEvidence: () => void;
  tagsReadOnly?: boolean;
  onTagsSave?: (tags: string[]) => void;
  virustotalContext?: VirusTotalIndicatorContext | null;
  abuseipdbContext?: AbuseIPDBIndicatorContext | null;
  memberClusterCount: number;
  discoveredAssociationCount: number;
  related: RelatedIndicators | null;
  intelligenceRequirements: IntelligenceRequirement[];
  threatActorContext?: IndicatorThreatActorContext;
  onNavigateIntel?: () => void;
  environmentSeen?: IndicatorEnvironmentSeen;
  environmentScopeHubView?: boolean;
  onGenerateReport?: (sensitivity: import("@/lib/types").Sensitivity) => void;
}) {
  const tenantAssets = useStore((s) => s.tenantAssets);
  const irMatches = useMemo(
    () => matchingIRs(indicator, intelligenceRequirements),
    [indicator, intelligenceRequirements]
  );
  const decisionRecord = useMemo(
    () =>
      buildIndicatorDecisionRecord({
        indicator,
        evidence,
        sources,
        tenantAssets,
        irMatchIds: irMatches.map((ir) => ir.id),
      }),
    [indicator, evidence, sources, tenantAssets, irMatches]
  );

  const {
    orgContext,
    recommendation,
    enrichedProfile,
    brief,
    source,
    suggestedSteps,
    stepsSource,
    synthesisLoading,
    thinkingTarget,
    thinkingActive,
    thinkingDurationMs,
    showThinking,
  } = useIndicatorPanelBrief({
    indicator,
    verdict,
    intelProfile,
    evidence,
    sources,
    cases,
    sourceAgreement,
    memberClusterCount,
    discoveredAssociationCount,
    related,
    intelligenceRequirements,
  });

  const traits = useMemo(
    () =>
      buildIndicatorTraits({
        indicatorType: indicator.type,
        virustotalContext,
        abuseipdbContext,
      }),
    [indicator.type, virustotalContext, abuseipdbContext]
  );

  return (
    <>
      <IndicatorDetailHero
        indicator={indicator}
        verdict={verdict}
        evidence={evidence}
        traits={traits}
        submitter={submitter}
        internalObsTotal={internalObsTotal}
        canPromote={canPromote}
        canDeprecate={canDeprecate}
        isOverlay={isOverlay}
        onPromote={onPromote}
        onDeprecate={onDeprecate}
        tagsReadOnly={tagsReadOnly}
        onTagsSave={onTagsSave}
        onGenerateReport={onGenerateReport}
      />
      <IndicatorSnapshotStrip
        evidenceCount={evidence.length}
        totalObservations={totalObservations}
        environmentSeen={environmentSeen}
        environmentScopeHubView={environmentScopeHubView}
      />
      <IndicatorRecommendationCard
        indicator={indicator}
        verdict={verdict}
        evidence={evidence}
        sources={sources}
        linkedCases={cases}
        currentUserId={currentUserId}
        recommendation={recommendation}
        orgContext={orgContext}
        hubSignals={decisionRecord.hubSignals}
        irMatches={irMatches}
        headline={decisionRecord.headline}
        onNavigateEvidence={onNavigateEvidence}
      />
      {threatActorContext?.hasContext && onNavigateIntel && (
        <div className="space-y-1">
          <IndicatorThreatActorSection context={threatActorContext} variant="compact" />
          <button
            type="button"
            onClick={onNavigateIntel}
            className="text-[12px] text-violet-200/70 transition-colors hover:text-violet-200"
          >
            View full attribution on Intel tab →
          </button>
        </div>
      )}
      <IndicatorIntelSynthesis
        profile={enrichedProfile}
        brief={brief}
        briefSource={source}
        suggestedSteps={suggestedSteps}
        stepsSource={stepsSource}
        synthesisLoading={synthesisLoading}
        thinkingTarget={thinkingTarget}
        thinkingActive={thinkingActive}
        thinkingDurationMs={thinkingDurationMs}
        showThinking={showThinking}
      />
    </>
  );
}
