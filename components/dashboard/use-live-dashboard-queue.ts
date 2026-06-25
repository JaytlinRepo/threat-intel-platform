"use client";

import { useMemo } from "react";
import { TriageRow, computeIRMatches } from "@/components/triage/triage-row";
import { computeVerdict, bucketFromScore } from "@/lib/scoring";
import { computeRelevance } from "@/lib/relevance";
import { evaluateIndicatorThreatFocus } from "@/lib/indicator-threat-focus";
import {
  matchesMultiPartnerFilter,
  partnerBreadthScore,
  rollupPartnerObservations,
  type PartnerObservationRollup,
} from "@/lib/consortium-hub";
import { LIVE_RELEVANCE_FLOOR } from "@/lib/live-dashboard";
import type {
  Evidence,
  Indicator,
  IntelligenceRequirement,
  Source,
  ThreatGroup,
  User,
  Verdict,
  Workspace,
  WorkspaceObservation,
} from "@/lib/types";

export type LiveRankedIndicator = {
  i: Indicator;
  verdict: Verdict;
  relevance: ReturnType<typeof computeRelevance>;
  hubRollup: PartnerObservationRollup | null;
};

const SUPPRESSED_BUCKETS = new Set<ReturnType<typeof bucketFromScore>>(["low", "benign", "unknown"]);

export function useLiveDashboardQueue(input: {
  indicators: Indicator[];
  evidence: Evidence[];
  sources: Record<string, Source>;
  irs: IntelligenceRequirement[];
  groups: ThreatGroup[];
  user: User | undefined;
  hubView: boolean;
  workspaceObservations: WorkspaceObservation[];
  participantWorkspaces: Workspace[];
  integrationWorkspaceIds: string[];
  multiPartnerOnly: boolean;
  multiPartnerMin: number;
}) {
  const {
    indicators,
    evidence,
    sources,
    irs,
    groups,
    user,
    hubView,
    workspaceObservations,
    participantWorkspaces,
    integrationWorkspaceIds,
    multiPartnerOnly,
    multiPartnerMin,
  } = input;

  const ranked = useMemo(() => {
    if (!user) return [] as LiveRankedIndicator[];
    return indicators
        .filter((i) => i.state !== "deprecated")
        .map((i) => {
          const ev = evidence.filter((e) => e.subjectId === i.id);
          const verdict = computeVerdict(i, ev, sources);
          const irMatches = computeIRMatches(i, irs, groups);
          const hubRollup = hubView
            ? rollupPartnerObservations(i, workspaceObservations, participantWorkspaces, {
                integrationWorkspaceIds,
              })
            : null;
          const relevance = computeRelevance({
            indicator: i,
            verdict,
            activeIRs: irs.filter((ir) => ir.active),
            analyst: user,
            irMatches,
            assetCriticality: i.activityClass === "c2" ? 0.9 : 0.5,
            threatGroupFit: i.threatGroupIds.length > 0 ? 0.85 : 0.2,
            sourceAgreement: 0.6,
            partnerBreadth: hubRollup ? partnerBreadthScore(hubRollup) : undefined,
          });
          return { i, verdict, relevance, hubRollup };
        })
        .sort((a, b) => b.relevance.total - a.relevance.total);
  }, [
      indicators,
      evidence,
      sources,
      irs,
      groups,
      user,
      hubView,
      workspaceObservations,
      participantWorkspaces,
      integrationWorkspaceIds,
  ]);

  const withPartnerFilter = (list: LiveRankedIndicator[]) =>
    multiPartnerOnly && hubView
      ? list.filter((r) => r.hubRollup && matchesMultiPartnerFilter(r.hubRollup, multiPartnerMin))
      : list;

  const isBucketSuppressed = (r: LiveRankedIndicator) =>
    SUPPRESSED_BUCKETS.has(bucketFromScore(r.verdict.score));

  const isNoiseSuppressed = (r: LiveRankedIndicator) => {
    const ev = evidence.filter((e) => e.subjectId === r.i.id);
    return evaluateIndicatorThreatFocus({
      indicator: r.i,
      evidence: ev,
      sources,
    }).suppressInThreatFocusView;
  };

  const aboveFloor = withPartnerFilter(
    ranked.filter(
      (r) =>
        r.relevance.total >= LIVE_RELEVANCE_FLOOR &&
        !isBucketSuppressed(r) &&
        !isNoiseSuppressed(r)
    )
  );
  const belowFloor = ranked.filter(
    (r) =>
      r.relevance.total < LIVE_RELEVANCE_FLOOR ||
      isBucketSuppressed(r) ||
      isNoiseSuppressed(r)
  );

  return { ranked, aboveFloor, belowFloor, withPartnerFilter, isBucketSuppressed, isNoiseSuppressed };
}
