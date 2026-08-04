"use client";

import { useMemo } from "react";
import { computeIRMatches } from "@/lib/ir-match";
import { computeIndicatorVerdict } from "@/lib/indicator-verdict";
import { computeRelevance } from "@/lib/relevance";
import { computeIndicatorCveSignal } from "@/lib/vulnerabilities/cve-indicator-signals";
import { evaluateIndicatorThreatFocus } from "@/lib/indicator-threat-focus";
import {
  matchesMultiPartnerFilter,
  partnerBreadthScore,
  rollupPartnerObservations,
  type PartnerObservationRollup,
} from "@/lib/consortium-hub";
import { isLiveQueueBucketSuppressed, LIVE_RELEVANCE_FLOOR } from "@/lib/live-dashboard";
import { indexEvidenceByIndicatorId } from "@/lib/evidence-index";
import type {
  Evidence,
  Indicator,
  IndicatorCveLink,
  IntelligenceRequirement,
  Source,
  ThreatGroup,
  User,
  Verdict,
  Vulnerability,
  Workspace,
  WorkspaceObservation,
} from "@/lib/types";

export type LiveRankedIndicator = {
  i: Indicator;
  verdict: Verdict;
  relevance: ReturnType<typeof computeRelevance>;
  hubRollup: PartnerObservationRollup | null;
  cveSignal: ReturnType<typeof computeIndicatorCveSignal>;
};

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
  kevLinkedOnly?: boolean;
  indicatorCveLinks?: IndicatorCveLink[];
  vulnerabilities?: Vulnerability[];
  tenantAssets?: import("@/lib/types").TenantAsset[];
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
    kevLinkedOnly = false,
    indicatorCveLinks = [],
    vulnerabilities = [],
    tenantAssets = [],
  } = input;

  const cveContext = useMemo(
    () => ({ indicatorCveLinks, vulnerabilities, evidence }),
    [indicatorCveLinks, vulnerabilities, evidence]
  );

  const ranked = useMemo(() => {
    if (!user) return [] as LiveRankedIndicator[];
    const evidenceByIndicatorId = indexEvidenceByIndicatorId(evidence);
    return indicators
        .filter((i) => i.state !== "deprecated")
        .map((i) => {
          const ev = evidenceByIndicatorId.get(i.id) ?? [];
          const cveSignal = computeIndicatorCveSignal({
            indicatorId: i.id,
            indicatorCveLinks,
            vulnerabilities,
            evidence,
            tenantAssets,
          });
          // Omit wall-clock `now` — vendor-only inventory uses the same
          // evidence-derived fresh clock as Lookup (see computeIndicatorVerdict).
          const verdict = computeIndicatorVerdict(i, ev, sources, null, undefined, cveSignal);
          const irMatches = computeIRMatches(i, irs, groups, cveContext);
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
            cveUrgency: cveSignal?.urgency ?? 0,
          });
          return { i, verdict, relevance, hubRollup, cveSignal };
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
      indicatorCveLinks,
      vulnerabilities,
      tenantAssets,
      cveContext,
  ]);

  const withPartnerFilter = (list: LiveRankedIndicator[]) => {
    let out =
      multiPartnerOnly && hubView
        ? list.filter((r) => r.hubRollup && matchesMultiPartnerFilter(r.hubRollup, multiPartnerMin))
        : list;
    if (kevLinkedOnly) {
      out = out.filter((r) => r.cveSignal?.kevLinked);
    }
    return out;
  };

  const isBucketSuppressed = (r: LiveRankedIndicator) =>
    // A confirmed control bypass near-vetoes noise classification (§4.6) — a
    // low vendor score can't bury a known-bad that got THROUGH our controls.
    !r.i.internalBypassed && isLiveQueueBucketSuppressed(r.verdict.score);

  const evidenceByIndicatorId = useMemo(
    () => indexEvidenceByIndicatorId(evidence),
    [evidence]
  );

  const isNoiseSuppressed = (r: LiveRankedIndicator) => {
    const ev = evidenceByIndicatorId.get(r.i.id) ?? [];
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
