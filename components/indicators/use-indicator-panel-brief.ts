"use client";

import { useMemo } from "react";
import { useIndicatorAgentBrief } from "@/components/indicators/use-indicator-agent-brief";
import { buildIndicatorBriefToolContext } from "@/lib/indicator-brief-context";
import type { IndicatorIntelProfile } from "@/lib/indicator-intel-profile";
import { matchingIRs } from "@/lib/ir-match";
import type { RelatedIndicators } from "@/lib/indicator-relations";
import { buildIndicatorSuggestedSteps } from "@/lib/indicator-suggested-actions";
import type { SourceAgreement } from "@/lib/source-agreement";
import { useStore } from "@/lib/store";
import type { Case, Evidence, Indicator, IntelligenceRequirement, Source, Verdict } from "@/lib/types";
import { useIndicatorRecommendation } from "@/components/indicators/use-indicator-recommendation";

export function useIndicatorPanelBrief(input: {
  indicator: Indicator;
  verdict: Verdict;
  intelProfile: IndicatorIntelProfile;
  evidence: Evidence[];
  sources: Record<string, Source>;
  cases: Case[];
  sourceAgreement: SourceAgreement;
  memberClusterCount: number;
  discoveredAssociationCount: number;
  related: RelatedIndicators | null;
  intelligenceRequirements: IntelligenceRequirement[];
}) {
  const {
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
  } = input;

  const currentTenantId = useStore((s) => s.currentTenantId);
  const threatGroups = useStore((s) => s.threatGroups);

  const { orgContext, recommendation } = useIndicatorRecommendation(
    indicator,
    verdict,
    evidence,
    sources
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
    [
      indicator,
      enrichedProfile,
      recommendation,
      orgContext,
      sourceAgreement,
      evidence,
      sources,
      threatGroups,
      workflow,
    ]
  );

  const briefState = useIndicatorAgentBrief({
    tenantId: currentTenantId,
    toolContext,
    intelProfile: enrichedProfile,
    deterministicSteps,
    waitForExternal: true,
  });

  return {
    orgContext,
    recommendation,
    enrichedProfile,
    ...briefState,
  };
}
