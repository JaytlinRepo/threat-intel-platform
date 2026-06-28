// Analyst view — the §10.1 24-hour audience. Triage queue is the focal point;
// the right rail surfaces active IRs + ranking rationale + personal state.

"use client";
import { useEffect, useMemo, useState } from "react";
import { useStore, useSourcesMap } from "@/lib/store";
import { computeIndicatorActivity } from "@/lib/indicator-activity";
import {
  computeModelCalibrationFromEvents,
  computeTriageTrendSeries,
  countSourceReliabilityChanges,
} from "@/lib/demo-metrics";
import { HelpCircle } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { TEACHING_KEYS } from "@/lib/teaching-state";
import {
  isOnboardingBannerDismissed,
  needsFirstIntegration,
} from "@/lib/onboarding";
import {
  canViewPartnerRollup,
  getParticipantWorkspaces,
  canUseMultiPartnerFilter,
  isMultiPartnerSignal,
  multiPartnerFilterThreshold,
} from "@/lib/consortium-hub";
import {
  TeachingCard,
  TeachingLink,
  TeachingStep,
} from "@/components/teaching/teaching-card";
import { MorningBrief } from "@/components/dashboard/morning-brief";
import { buildMorningBrief } from "@/lib/morning-brief";
import { useLiveDashboardQueue } from "@/components/dashboard/use-live-dashboard-queue";
import { LiveDashboardActivitySection } from "@/components/dashboard/live-dashboard-widgets";
import { computeScoreDispositionDisagreements } from "@/lib/score-disposition-calibration";
import { useEntityOverlay } from "@/components/shell/entity-overlay";
import {
  LIVE_ANALYST_LEVER,
  LIVE_LAST_LOOK_KEY,
  computeLiveDashboardActiveGroups,
  computeLiveDashboardIRCoverage,
  formatLiveDashboardClock,
} from "@/lib/live-dashboard";
import { bucketFromScore } from "@/lib/scoring";
import { countKevVulnerabilities } from "@/lib/platform-feeds/kev-display";
import { LiveViewAdminOnboardingBanner } from "@/components/dashboard/live-view-onboarding-banner";
import { LiveViewStatStrip } from "@/components/dashboard/live-view-stat-strip";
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
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [multiPartnerOnly, setMultiPartnerOnly] = useState(false);
  const [kevLinkedOnly, setKevLinkedOnly] = useState(false);
  const [showSuppressed, setShowSuppressed] = useState(false);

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

  const { ranked, aboveFloor, belowFloor, withPartnerFilter } = useLiveDashboardQueue({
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

  const visible = showSuppressed ? withPartnerFilter(ranked) : aboveFloor;

  const critical = aboveFloor.filter((r) => bucketFromScore(r.verdict.score) === "critical").length;
  const high = aboveFloor.filter((r) => bucketFromScore(r.verdict.score) === "high").length;
  const internal = aboveFloor.filter((r) => r.i.internalObservation).length;
  const massScanners = aboveFloor.filter((r) => r.i.isMassScanner).length;
  const lowConfidence = aboveFloor.filter((r) => r.verdict.flaggedLowConfidence).length;
  const knownExploited = useMemo(
    () => countKevVulnerabilities(vulnerabilities, evidence, indicatorCveLinks),
    [vulnerabilities, evidence, indicatorCveLinks]
  );
  const multiPartnerSignals = useMemo(() => {
    if (!hubView) return 0;
    return aboveFloor.filter((r) => r.hubRollup && isMultiPartnerSignal(r.hubRollup)).length;
  }, [aboveFloor, hubView]);

  const trendSeries = useMemo(() => computeTriageTrendSeries(ranked), [ranked]);
  const sourceReliabilityChanges = useMemo(
    () => countSourceReliabilityChanges(events),
    [events]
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

  const morningPriorities = useMemo(
    () =>
      user
        ? buildMorningBrief(
            aboveFloor,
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
    [aboveFloor, evidence, sources, groups, tenantAssets, irs, campaigns, indicators, user]
  );

  if (!user) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-[14px] text-[#D6D8D8]/70">
        Loading analyst context…
      </div>
    );
  }

  return (
    <div className="w-full min-w-0">
      <section className="space-y-8">
        <TeachingCard teachingKey={TEACHING_KEYS.liveDashboard} title="How to read this page">
          <TeachingStep n={1}>
            Start with the <strong className="font-medium text-[#D6D8D8]">morning brief</strong> —
            three ranked priorities with recommended actions and evidence chains.
          </TeachingStep>
          <TeachingStep n={2}>
            The tiles summarize severity and noise — internal observation and mass scanners matter
            most.
          </TeachingStep>
          <TeachingStep n={3}>
            The <strong className="font-medium text-[#D6D8D8]">active queue</strong> is ranked by
            relevance to you, not volume. Expand suppressed items only when you need the long tail.
          </TeachingStep>
          <TeachingStep n={4}>
            Open any row in the <TeachingLink href="/workbench">Workbench</TeachingLink> for the
            full evidence trail, score breakdown, and challenge flow.
          </TeachingStep>
        </TeachingCard>

        {showOnboardingBanner && (
          <LiveViewAdminOnboardingBanner onDismiss={() => setBannerDismissed(true)} />
        )}

        <MorningBrief priorities={morningPriorities} newSinceLastLook={newSinceLastLook} />

        <div>
          <div className="flex items-center gap-1.5">
            <span className="text-[12px] uppercase tracking-[0.14em] text-[#D6D8D8]/78">
              Home · ranked by relevance
            </span>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label="How is this ranked?"
                  className="inline-flex h-3.5 w-3.5 items-center justify-center text-[#D6D8D8]/72 hover:text-[#D6D8D8]/85 transition-colors"
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom" align="start" className="max-w-[320px]">
                <div className="text-[13px] leading-relaxed">
                  <div className="font-semibold text-[#D6D8D8] mb-1.5">How this queue is ranked</div>
                  <ul className="space-y-1 text-[#D6D8D8]/80">
                    <li>Internal observation — strongest single signal.</li>
                    <li>IR alignment — your active priority requirements.</li>
                    <li>Activity character — C2 &amp; exfil &gt; scanning.</li>
                    <li>Recency, threat profile fit, source agreement.</li>
                  </ul>
                  <p className="mt-2 text-[#D6D8D8]/70">
                    Volume is shown but never weighted. Confirmed mass scanners are visually labeled
                    and suppressed unless internally observed.
                  </p>
                </div>
              </TooltipContent>
            </Tooltip>
          </div>
          <h1 className="mt-3 text-[32px] leading-[1.1] font-medium tracking-[-0.02em] text-[#D6D8D8]">
            Today&apos;s signal.
          </h1>
          <div className="mt-3 inline-flex items-center gap-2 text-[14px] text-[#D6D8D8]/70">
            <span className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/78">Tuned for</span>
            <span className="text-[#D6D8D8]/85">{LIVE_ANALYST_LEVER[user.id] ?? "—"}</span>
          </div>
        </div>

        <LiveViewStatStrip
          critical={critical}
          high={high}
          internal={internal}
          massScanners={massScanners}
          lowConfidence={lowConfidence}
          knownExploited={knownExploited}
          trendSeries={trendSeries}
          hubView={hubView}
          participantWorkspaceCount={participantWorkspaces.length}
          multiPartnerSignals={multiPartnerSignals}
        />
      </section>

      <LiveDashboardActivitySection activity={activity} />

      <section className="mt-12 grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-10">
        <LiveViewActiveQueue
          lastLook={lastLook}
          newSinceLastLook={newSinceLastLook}
          aboveFloor={aboveFloor}
          belowFloor={belowFloor}
          visible={visible}
          showSuppressed={showSuppressed}
          onToggleSuppressed={() => setShowSuppressed((v) => !v)}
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
        />

        <LiveViewRightRail
          irs={irs}
          irCoverage={irCoverage}
          sourceReliabilityChanges={sourceReliabilityChanges}
          modelCalibration={modelCalibration}
          scoreDisagreements={scoreDisagreements}
          onOpenIndicator={openIndicator}
        />
      </section>
    </div>
  );
}
