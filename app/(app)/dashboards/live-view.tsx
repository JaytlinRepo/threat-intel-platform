// Analyst view — the §10.1 24-hour audience. Triage queue is the focal point;
// the right rail surfaces active IRs + ranking rationale + personal state.

"use client";
import { useEffect, useMemo, useState } from "react";
import { useStore, useSourcesMap } from "@/lib/store";
import { computeIndicatorActivity } from "@/lib/indicator-activity";
import {
  computeModelCalibrationFromEvents,
} from "@/lib/demo-metrics";
import {
  isOnboardingBannerDismissed,
  needsFirstIntegration,
} from "@/lib/onboarding";
import {
  canViewPartnerRollup,
  getParticipantWorkspaces,
  canUseMultiPartnerFilter,
  multiPartnerFilterThreshold,
} from "@/lib/consortium-hub";
import { MorningBrief } from "@/components/dashboard/morning-brief";
import { buildMorningBrief } from "@/lib/morning-brief";
import { AlertsInbox } from "@/components/alerts/alerts-inbox";
import { deriveActNowAlerts } from "@/lib/alerts/alert-adapter";
import { buildIndicatorDecisionRecord } from "@/lib/indicator-decision-record";
import { useLiveDashboardQueue } from "@/components/dashboard/use-live-dashboard-queue";
import { LiveDashboardActivitySection } from "@/components/dashboard/live-dashboard-widgets";
import { computeScoreDispositionDisagreements } from "@/lib/score-disposition-calibration";
import { useEntityOverlay } from "@/components/shell/entity-overlay";
import {
  LIVE_LAST_LOOK_KEY,
  computeLiveDashboardActiveGroups,
  computeLiveDashboardIRCoverage,
} from "@/lib/live-dashboard";
import { collectWatchlistQueueHits } from "@/lib/watchlist-alerts";
import { countKevVulnerabilities } from "@/lib/platform-feeds/kev-display";
import { LiveViewAdminOnboardingBanner } from "@/components/dashboard/live-view-onboarding-banner";
import { LiveViewActiveQueue } from "@/components/dashboard/live-view-active-queue";
import { LiveViewRightRail } from "@/components/dashboard/live-view-right-rail";

export function LiveView() {
  const { openIndicator } = useEntityOverlay();
  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const events = useStore((s) => s.events);
  const sources = useSourcesMap();
  const irs = useStore((s) => s.intelligenceRequirements);
  const groups = useStore((s) => s.threatGroups);
  const campaigns = useStore((s) => s.campaigns);
  const user = useStore((s) => s.users.find((u) => u.id === s.currentUserId));
  const integrations = useStore((s) => s.integrations);
  const vulnerabilities = useStore((s) => s.vulnerabilities);
  const indicatorCveLinks = useStore((s) => s.indicatorCveLinks ?? []);
  const tenantFeatures = useStore((s) => s.tenantFeatures);
  const workspaces = useStore((s) => s.workspaces);
  const workspaceObservations = useStore((s) => s.workspaceObservations);
  const tenantAssets = useStore((s) => s.tenantAssets);
  const watchlists = useStore((s) => s.watchlists);
  const savedSearches = useStore((s) => s.savedSearches);
  const acknowledgeWatchlist = useStore((s) => s.acknowledgeWatchlist);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [multiPartnerOnly, setMultiPartnerOnly] = useState(false);
  const [kevLinkedOnly, setKevLinkedOnly] = useState(false);

  const hubView = user ? canViewPartnerRollup(user, tenantFeatures) : false;
  const isAdmin = user?.role === "admin";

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
        .filter((id): id is string => Boolean(id)),
    [integrations]
  );

  const multiPartnerMin = multiPartnerFilterThreshold(participantWorkspaces.length);
  const showMultiPartnerFilter = hubView && canUseMultiPartnerFilter(participantWorkspaces.length);

  useEffect(() => {
    setBannerDismissed(isOnboardingBannerDismissed());
  }, []);

  useEffect(() => {
    if (!showMultiPartnerFilter) setMultiPartnerOnly(false);
  }, [showMultiPartnerFilter]);

  const showOnboardingBanner =
    isAdmin &&
    !bannerDismissed &&
    needsFirstIntegration(indicators.length, integrations.filter((i) => i.authConfigured).length);

  const { ranked, aboveFloor, withPartnerFilter } = useLiveDashboardQueue({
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
    kevLinkedOnly,
    indicatorCveLinks,
    vulnerabilities,
    tenantAssets,
  });

  const queue = withPartnerFilter(ranked);

  const knownExploited = useMemo(
    () => countKevVulnerabilities(vulnerabilities, evidence, indicatorCveLinks),
    [vulnerabilities, evidence, indicatorCveLinks]
  );

  const modelCalibration = useMemo(
    () => computeModelCalibrationFromEvents(events),
    [events]
  );
  const scoreDisagreements = useMemo(
    () => computeScoreDispositionDisagreements(events, indicators),
    [events, indicators]
  );

  const queueStats = useMemo(() => {
    const now = Date.now();
    const ages = aboveFloor.map((r) => (now - new Date(r.i.createdAt).getTime()) / 3_600_000);
    if (ages.length === 0) return { avgDwellH: 0, oldestH: 0 };
    const avg = ages.reduce((s, v) => s + v, 0) / ages.length;
    return { avgDwellH: avg, oldestH: Math.max(...ages) };
  }, [aboveFloor]);

  const queueSeries = useMemo(() => {
    const tail = [12, 10, 9, 8, 7, 6, aboveFloor.length];
    return tail;
  }, [aboveFloor.length]);
  const queueDelta = queueSeries[queueSeries.length - 1] - queueSeries[queueSeries.length - 2];

  const activity = useMemo(
    () => computeIndicatorActivity(indicators, evidence),
    [indicators, evidence]
  );

  const irCoverage = useMemo(
    () => computeLiveDashboardIRCoverage(indicators, irs, groups),
    [indicators, irs, groups]
  );

  const activeGroups = useMemo(
    () => computeLiveDashboardActiveGroups(aboveFloor.map((r) => r.i), groups),
    [aboveFloor, groups]
  );

  const [lastLook, setLastLook] = useState<Date | null>(null);
  useEffect(() => {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(LIVE_LAST_LOOK_KEY) : null;
    const prev = raw ? new Date(raw) : null;
    setLastLook(prev);
    try {
      localStorage.setItem(LIVE_LAST_LOOK_KEY, new Date().toISOString());
    } catch {
      /* ignore — private mode */
    }
  }, []);
  const newSinceLastLook = useMemo(() => {
    if (!lastLook) return null;
    const cutoff = lastLook.getTime();
    return aboveFloor.filter((r) => new Date(r.i.createdAt).getTime() > cutoff).length;
  }, [aboveFloor, lastLook]);

  const watchlistHits = useMemo(
    () =>
      user
        ? collectWatchlistQueueHits({
            watchlists,
            savedSearches,
            indicators,
            evidence,
            sources,
            userId: user.id,
            newOnly: true,
          })
        : [],
    [watchlists, savedSearches, indicators, evidence, sources, user]
  );

  // Attach the AUTHORITATIVE decision-record recommendation (the same engine the
  // queue row + morning brief use) to each above-floor item, so the act-now inbox
  // and the queue can never disagree about the same indicator.
  const aboveFloorForAlert = useMemo(
    () =>
      aboveFloor.map((r) => {
        const ev = evidence.filter(
          (e) => e.subjectId === r.i.id && e.subjectKind === "indicator"
        );
        const rec = buildIndicatorDecisionRecord({
          indicator: r.i,
          evidence: ev,
          sources,
          tenantAssets,
          indicatorCveLinks,
          vulnerabilities,
        }).recommendation;
        return {
          ...r,
          recommendation: {
            action: rec.action,
            actionLabel: rec.actionLabel,
            confidencePct: rec.confidencePct,
          },
        };
      }),
    [aboveFloor, evidence, sources, tenantAssets, indicatorCveLinks, vulnerabilities]
  );

  // De-dup the three priority surfaces so no indicator repeats across them:
  //   inbox  = "act now" (block / control-bypass containment)
  //   brief  = the top monitor-tier priorities that AREN'T already acting-now
  //   queue  = the full list, with inbox+brief items flagged as featured
  const actNowIds = useMemo(
    () =>
      new Set(
        deriveActNowAlerts(aboveFloorForAlert, { threatGroups: groups, tenantAssets }).map(
          (a) => a.indicatorId
        )
      ),
    [aboveFloorForAlert, groups, tenantAssets]
  );

  const briefRanked = useMemo(
    () => aboveFloor.filter((r) => !actNowIds.has(r.i.id)),
    [aboveFloor, actNowIds]
  );

  const morningPriorities = useMemo(
    () =>
      user
        ? buildMorningBrief(
            briefRanked,
            evidence,
            sources,
            groups,
            tenantAssets,
            irs,
            campaigns,
            indicators,
            3
          )
        : [],
    [briefRanked, evidence, sources, groups, tenantAssets, irs, campaigns, indicators, user]
  );

  const featuredIndicatorIds = useMemo(() => {
    const ids = new Set(actNowIds);
    for (const p of morningPriorities) ids.add(p.indicator.id);
    return ids;
  }, [actNowIds, morningPriorities]);

  if (!user) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-[14px] text-foreground/70">
        Loading analyst context…
      </div>
    );
  }

  return (
    <div className="w-full min-w-0 space-y-6">
      {showOnboardingBanner && (
        <LiveViewAdminOnboardingBanner onDismiss={() => setBannerDismissed(true)} />
      )}

      <AlertsInbox
        ranked={aboveFloorForAlert}
        threatGroups={groups}
        tenantAssets={tenantAssets}
        onOpenIndicator={openIndicator}
      />

      {morningPriorities.length > 0 && (
        <MorningBrief priorities={morningPriorities} newSinceLastLook={newSinceLastLook} />
      )}

      <LiveDashboardActivitySection activity={activity} />

      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-[1fr_320px]">
        <LiveViewActiveQueue
          lastLook={lastLook}
          newSinceLastLook={newSinceLastLook}
          watchlistHits={watchlistHits}
          onAcknowledgeWatchlist={acknowledgeWatchlist}
          onOpenIndicator={openIndicator}
          aboveFloor={aboveFloor}
          queue={queue}
          queueDelta={queueDelta}
          queueStats={queueStats}
          activeGroups={activeGroups}
          showMultiPartnerFilter={showMultiPartnerFilter}
          multiPartnerOnly={multiPartnerOnly}
          onToggleMultiPartner={() => setMultiPartnerOnly((v) => !v)}
          kevLinkedOnly={kevLinkedOnly}
          onToggleKevLinked={() => setKevLinkedOnly((v) => !v)}
          knownExploitedCount={knownExploited}
          multiPartnerMin={multiPartnerMin}
          participantWorkspaceCount={participantWorkspaces.length}
          totalIndicatorCount={indicators.length}
          featuredIndicatorIds={featuredIndicatorIds}
        />

        <LiveViewRightRail
          irs={irs}
          irCoverage={irCoverage}
          modelCalibration={modelCalibration}
          scoreDisagreements={scoreDisagreements}
          onOpenIndicator={openIndicator}
        />
      </div>
    </div>
  );
}
