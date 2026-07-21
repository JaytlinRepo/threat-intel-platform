// Analyst view — the §10.1 24-hour audience. Act-now inbox for containment;
// active queue is the single priority list (no parallel “focus” / activity lists).

"use client";
import { useEffect, useMemo, useState } from "react";
import { useStore, useSourcesMap } from "@/lib/store";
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
import { AlertsInbox } from "@/components/alerts/alerts-inbox";
import { deriveActNowAlerts } from "@/lib/alerts/alert-adapter";
import { buildIndicatorDecisionRecord } from "@/lib/indicator-decision-record";
import { useLiveDashboardQueue } from "@/components/dashboard/use-live-dashboard-queue";
import { useEntityOverlay } from "@/components/shell/entity-overlay";
import {
  LIVE_LAST_LOOK_KEY,
  computeLiveDashboardActiveGroups,
} from "@/lib/live-dashboard";
import { collectWatchlistQueueHits } from "@/lib/watchlist-alerts";
import { countKevVulnerabilities } from "@/lib/platform-feeds/kev-display";
import { LiveViewAdminOnboardingBanner } from "@/components/dashboard/live-view-onboarding-banner";
import { LiveViewActiveQueue } from "@/components/dashboard/live-view-active-queue";

export function LiveView() {
  const { openIndicator } = useEntityOverlay();
  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const sources = useSourcesMap();
  const irs = useStore((s) => s.intelligenceRequirements);
  const groups = useStore((s) => s.threatGroups);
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

  // Same decision engine as queue rows, so the act-now inbox never disagrees.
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

  const featuredIndicatorIds = useMemo(
    () =>
      new Set(
        deriveActNowAlerts(aboveFloorForAlert, { threatGroups: groups, tenantAssets }).map(
          (a) => a.indicatorId
        )
      ),
    [aboveFloorForAlert, groups, tenantAssets]
  );

  if (!user) {
    return (
      <div className="px-1 py-6 text-[14px] text-foreground/70">Loading analyst context…</div>
    );
  }

  return (
    <div className="w-full min-w-0 space-y-3">
      {showOnboardingBanner && (
        <LiveViewAdminOnboardingBanner onDismiss={() => setBannerDismissed(true)} />
      )}

      <AlertsInbox
        ranked={aboveFloorForAlert}
        threatGroups={groups}
        tenantAssets={tenantAssets}
        onOpenIndicator={openIndicator}
      />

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
    </div>
  );
}
