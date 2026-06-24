"use client";

import { useMemo } from "react";
import { IndicatorDetailHero } from "@/components/indicators/indicator-detail-hero";
import { IndicatorIntelBrief } from "@/components/indicators/indicator-intel-brief";
import { IndicatorRecommendationCard } from "@/components/indicators/indicator-recommendation-card";
import { IndicatorSnapshotStrip } from "@/components/indicators/indicator-snapshot-strip";
import { useIndicatorAgentBrief } from "@/components/indicators/use-indicator-agent-brief";
import { buildIndicatorBriefToolContext } from "@/lib/indicator-brief-context";
import type { IndicatorIntelProfile } from "@/lib/indicator-intel-profile";
import { buildIndicatorTraits } from "@/lib/indicator-traits";
import { computeIndicatorRecommendation } from "@/lib/indicator-recommendation";
import type { AbuseIPDBIndicatorContext } from "@/lib/connectors/abuseipdb-types";
import type { VirusTotalIndicatorContext } from "@/lib/enrichment/virustotal-display";
import { correlateIndicatorToAssets } from "@/lib/org-context";
import type { SourceAgreement } from "@/lib/source-agreement";
import { useStore } from "@/lib/store";
import type { Case, Evidence, Indicator, Source, User, Verdict } from "@/lib/types";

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
  virustotalContext,
  abuseipdbContext,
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
  virustotalContext?: VirusTotalIndicatorContext | null;
  abuseipdbContext?: AbuseIPDBIndicatorContext | null;
}) {
  const tenantAssets = useStore((s) => s.tenantAssets);

  const orgContext = useMemo(
    () => correlateIndicatorToAssets(indicator, tenantAssets),
    [indicator, tenantAssets]
  );

  const recommendation = useMemo(
    () => computeIndicatorRecommendation(indicator, verdict, evidence, sources, orgContext),
    [indicator, verdict, evidence, sources, orgContext]
  );

  const toolContext = useMemo(
    () =>
      buildIndicatorBriefToolContext({
        indicator,
        intelProfile,
        recommendation,
        orgContext,
        sourceAgreement,
      }),
    [indicator, intelProfile, recommendation, orgContext, sourceAgreement]
  );

  const { brief, source, loading } = useIndicatorAgentBrief({
    toolContext,
    intelProfile,
    waitForExternal: intelProfile.external.loading,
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
        defaultExpanded
        onNavigateEvidence={onNavigateEvidence}
      />
      <IndicatorIntelBrief
        profile={intelProfile}
        agentBrief={brief}
        briefSource={source}
        briefLoading={loading}
      />
    </>
  );
}
