"use client";

import { useMemo } from "react";
import { IndicatorDetailHero } from "@/components/indicators/indicator-detail-hero";
import { IndicatorIntelSynthesis } from "@/components/indicators/indicator-intel-synthesis";
import { IndicatorRecommendationCard } from "@/components/indicators/indicator-recommendation-card";
import { IndicatorSnapshotStrip } from "@/components/indicators/indicator-snapshot-strip";
import { useIndicatorAgentBrief } from "@/components/indicators/use-indicator-agent-brief";
import { buildIndicatorBriefToolContext } from "@/lib/indicator-brief-context";
import type { IndicatorIntelProfile } from "@/lib/indicator-intel-profile";
import { buildIndicatorTraits } from "@/lib/indicator-traits";
import { computeIndicatorRecommendation } from "@/lib/indicator-recommendation";
import type { AbuseIPDBIndicatorContext } from "@/lib/connectors/abuseipdb-types";
import type { VirusTotalIndicatorContext } from "@/lib/enrichment/virustotal-display";
import { matchingIRs } from "@/lib/ir-match";
import type { RelatedIndicators } from "@/lib/indicator-relations";
import { correlateIndicatorToAssets } from "@/lib/org-context";
import { buildIndicatorSuggestedSteps } from "@/lib/indicator-suggested-actions";
import type { SourceAgreement } from "@/lib/source-agreement";
import { useStore } from "@/lib/store";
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
  onNavigateEvidence,
  tagsReadOnly,
  onTagsSave,
  virustotalContext,
  abuseipdbContext,
  memberClusterCount,
  discoveredAssociationCount,
  related,
  intelligenceRequirements,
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
  onNavigateEvidence: () => void;
  tagsReadOnly?: boolean;
  onTagsSave?: (tags: string[]) => void;
  virustotalContext?: VirusTotalIndicatorContext | null;
  abuseipdbContext?: AbuseIPDBIndicatorContext | null;
  memberClusterCount: number;
  discoveredAssociationCount: number;
  related: RelatedIndicators | null;
  intelligenceRequirements: IntelligenceRequirement[];
}) {
  const tenantAssets = useStore((s) => s.tenantAssets);
  const currentTenantId = useStore((s) => s.currentTenantId);
  const threatGroups = useStore((s) => s.threatGroups);

  const orgContext = useMemo(
    () => correlateIndicatorToAssets(indicator, tenantAssets),
    [indicator, tenantAssets]
  );

  const recommendation = useMemo(
    () => computeIndicatorRecommendation(indicator, verdict, evidence, sources, orgContext),
    [indicator, verdict, evidence, sources, orgContext]
  );

  const matchedIrs = useMemo(
    () => matchingIRs(indicator, intelligenceRequirements),
    [indicator, intelligenceRequirements]
  );

  const deterministicSteps = useMemo(
    () =>
      buildIndicatorSuggestedSteps({
        indicator,
        verdict,
        recommendation,
        orgContext,
        sourceAgreement,
        matchedIrs,
        cases: cases.map((c) => ({ id: c.id, title: c.title, status: c.status })),
        related,
        memberClusterCount,
        discoveredAssociationCount,
        externalBullets: intelProfile.external.bullets,
      }),
    [
      indicator,
      verdict,
      recommendation,
      orgContext,
      sourceAgreement,
      matchedIrs,
      cases,
      related,
      memberClusterCount,
      discoveredAssociationCount,
      intelProfile.external.bullets,
    ]
  );

  const enrichedProfile = useMemo(
    () => ({ ...intelProfile, suggestedSteps: deterministicSteps }),
    [intelProfile, deterministicSteps]
  );

  const workflow = useMemo(
    () => ({
      openCaseCount: cases.filter((c) => c.status === "open" || c.status === "in_progress").length,
      matchedIrCount: matchedIrs.length,
      memberClusterCount,
      discoveredAssociationCount,
      relatedIndicatorCount: related?.totalDistinct ?? 0,
    }),
    [cases, matchedIrs.length, memberClusterCount, discoveredAssociationCount, related]
  );

  const toolContext = useMemo(
    () =>
      buildIndicatorBriefToolContext({
        indicator,
        intelProfile: enrichedProfile,
        recommendation,
        orgContext,
        sourceAgreement,
        evidence,
        sources,
        threatGroups,
        workflow,
      }),
    [indicator, enrichedProfile, recommendation, orgContext, sourceAgreement, evidence, sources, threatGroups, workflow]
  );

  const {
    brief,
    source,
    suggestedSteps,
    stepsSource,
    synthesisLoading,
    thinkingTarget,
    thinkingActive,
    thinkingDurationMs,
    showThinking,
  } = useIndicatorAgentBrief({
    tenantId: currentTenantId,
    toolContext,
    intelProfile: enrichedProfile,
    deterministicSteps,
    waitForExternal: true,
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
        traits={traits}
        submitter={submitter}
        internalObsTotal={internalObsTotal}
        canPromote={canPromote}
        canDeprecate={canDeprecate}
        isOverlay={isOverlay}
        onPromote={onPromote}
        onDeprecate={() => {}}
        tagsReadOnly={tagsReadOnly}
        onTagsSave={onTagsSave}
      />
      <IndicatorSnapshotStrip
        evidenceCount={evidence.length}
        totalObservations={totalObservations}
      />
      <IndicatorRecommendationCard
        indicator={indicator}
        verdict={verdict}
        evidence={evidence}
        sources={sources}
        linkedCases={cases}
        currentUserId={currentUserId}
        onNavigateEvidence={onNavigateEvidence}
      />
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
