// Analyst view — the §10.1 24-hour audience. Triage queue is the focal point;
// the right rail surfaces active IRs + ranking rationale + personal state.
//
// Originally lived at /home as its own page. Reachable now as the default tab
// of /dashboards. Reusable primitives (StatTile, DispositionOutcomesChart)
// import from components/dashboard so the weekly and executive tabs share them.

"use client";
import { useEffect, useMemo, useState } from "react";
import { useStore, useSourcesMap } from "@/lib/store";
import { TriageRow } from "@/components/triage/triage-row";
import { bucketFromScore } from "@/lib/scoring";
import { StatTile, dashboardCardClass } from "@/components/dashboard";
import { computeIndicatorActivity } from "@/lib/indicator-activity";
import {
  computeModelCalibrationFromEvents,
  computeTriageTrendSeries,
  countSourceReliabilityChanges,
} from "@/lib/demo-metrics";
import { EntityLink } from "@/components/shell/entity-overlay";
import { cn } from "@/lib/utils";
import {
  Activity,
  AlertTriangle,
  Building2,
  ChevronDown,
  Clock,
  EyeIcon,
  EyeOff,
  FileSearch,
  HelpCircle,
  Inbox,
  ShieldCheck,
  Target,
} from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import Link from "next/link";
import { TEACHING_KEYS } from "@/lib/teaching-state";
import {
  dismissOnboardingBanner,
  isOnboardingBannerDismissed,
  needsFirstIntegration,
} from "@/lib/onboarding";
import { EmptyState } from "@/components/onboarding/empty-state";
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
import { WorkbenchScrollTable } from "@/components/workbench/workbench-list-table";
import { MorningBrief } from "@/components/dashboard/morning-brief";
import { buildMorningBrief } from "@/lib/morning-brief";
import { useLiveDashboardQueue } from "@/components/dashboard/use-live-dashboard-queue";
import {
  LiveDashboardActivitySection,
  LiveDashboardCalibrationCard,
  LiveDashboardDisagreementCard,
  LiveDashboardDeltaBadge,
  LiveDashboardIRCoverageLine,
  LiveDashboardPriorityChip,
  liveDashboardPriorityTier,
} from "@/components/dashboard/live-dashboard-widgets";
import { computeScoreDispositionDisagreements } from "@/lib/score-disposition-calibration";
import { useEntityOverlay } from "@/components/shell/entity-overlay";
import {
  LIVE_ANALYST_LEVER,
  LIVE_LAST_LOOK_KEY,
  LIVE_RELEVANCE_FLOOR,
  computeLiveDashboardActiveGroups,
  computeLiveDashboardIRCoverage,
  formatLiveDashboardClock,
  formatLiveDashboardHours,
} from "@/lib/live-dashboard";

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
  const tenantFeatures = useStore((s) => s.tenantFeatures);
  const workspaces = useStore((s) => s.workspaces);
  const workspaceObservations = useStore((s) => s.workspaceObservations);
  const tenantAssets = useStore((s) => s.tenantAssets);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [multiPartnerOnly, setMultiPartnerOnly] = useState(false);

  const hubView = user ? canViewPartnerRollup(user, tenantFeatures) : false;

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
  });

  const [showSuppressed, setShowSuppressed] = useState(false);
  const visible = showSuppressed ? withPartnerFilter(ranked) : aboveFloor;

  const critical = aboveFloor.filter((r) => bucketFromScore(r.verdict.score) === "critical").length;
  const high = aboveFloor.filter((r) => bucketFromScore(r.verdict.score) === "high").length;
  const internal = aboveFloor.filter((r) => r.i.internalObservation).length;
  const massScanners = aboveFloor.filter((r) => r.i.isMassScanner).length;
  const lowConfidence = aboveFloor.filter((r) => r.verdict.flaggedLowConfidence).length;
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
          <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-[hsl(var(--brand-cyan))]/25 bg-[hsl(var(--brand-cyan))]/5 px-5 py-4">
            <div>
              <p className="text-[14px] font-medium text-[#D6D8D8]">Connect your first feed</p>
              <p className="mt-1 max-w-xl text-[13px] text-[#D6D8D8]/75">
                Your tenant has no indicators yet. Start with VirusTotal — paste an API key, run one
                sync, and your triage queue will populate.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href="/profile/integrations/setup"
                className="rounded-full border border-[#D6D8D8]/30 bg-white/[0.04] px-3 py-1.5 text-[13px] font-medium text-[#D6D8D8]"
              >
                Setup wizard
              </Link>
              <button
                type="button"
                onClick={() => {
                  dismissOnboardingBanner();
                  setBannerDismissed(true);
                }}
                className="text-[12px] text-[#D6D8D8]/72 hover:text-[#D6D8D8]/80"
              >
                Dismiss
              </button>
            </div>
          </div>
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

        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <StatTile label="Critical" value={critical} icon={AlertTriangle} tone="critical" series={trendSeries.critical} />
          <StatTile label="High" value={high} icon={Activity} tone="high" series={trendSeries.high} />
          <StatTile label="Internally observed" value={internal} icon={Target} tone="internal" series={trendSeries.internal} />
          <StatTile label="Mass scanners" value={massScanners} icon={EyeOff} tone="scanner" series={trendSeries.scanner} />
          <StatTile label="Low-confidence" value={lowConfidence} icon={ShieldCheck} tone="muted" series={trendSeries.muted} />
          {hubView && participantWorkspaces.length > 0 && (
            <StatTile
              label="Multi-partner signal"
              value={multiPartnerSignals}
              icon={Building2}
              tone="internal"
              series={trendSeries.internal}
            />
          )}
        </div>
      </section>

      <LiveDashboardActivitySection activity={activity} />

      <section className="mt-12 grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-10">
        <div>
          {lastLook && (
            <div className="mb-4 inline-flex items-center gap-2 rounded-md border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[14px]">
              <Clock className="h-3 w-3 text-[hsl(var(--brand-cyan))]" />
              {newSinceLastLook && newSinceLastLook > 0 ? (
                <span className="text-[#D6D8D8]/85">
                  <span className="font-mono tabular-nums text-[#D6D8D8]">{newSinceLastLook}</span> new
                  since you last looked at{" "}
                  <span className="font-mono tabular-nums">{formatLiveDashboardClock(lastLook)}</span>
                </span>
              ) : (
                <span className="text-[#D6D8D8]/70">
                  No new indicators since{" "}
                  <span className="font-mono tabular-nums text-[#D6D8D8]/85">
                    {formatLiveDashboardClock(lastLook)}
                  </span>
                </span>
              )}
            </div>
          )}

          <div className="flex items-end justify-between">
            <div>
              <div className="text-[12px] uppercase tracking-[0.14em] text-[#D6D8D8]/78">Active queue</div>
              <h2 className="mt-1 text-[20px] font-medium tracking-tight text-[#D6D8D8]">
                {aboveFloor.length} {aboveFloor.length === 1 ? "indicator" : "indicators"} above your
                relevance floor
              </h2>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-[#D6D8D8]/70">
                <LiveDashboardDeltaBadge value={queueDelta} suffix="from yesterday" />
                <span className="text-[#D6D8D8]/72">·</span>
                <span>
                  avg dwell{" "}
                  <span className="font-mono tabular-nums text-[#D6D8D8]">
                    {formatLiveDashboardHours(queueStats.avgDwellH)}
                  </span>
                </span>
                <span className="text-[#D6D8D8]/72">·</span>
                <span>
                  oldest{" "}
                  <span className="font-mono tabular-nums text-[#D6D8D8]">
                    {formatLiveDashboardHours(queueStats.oldestH)}
                  </span>
                </span>
              </div>
            </div>
            <Link
              href="/workbench"
              className="inline-flex items-center gap-2 rounded-full border border-[#D6D8D8]/30 bg-transparent px-4 py-1.5 text-[14px] font-medium text-[#D6D8D8] transition-colors hover:border-[#D6D8D8]/60"
            >
              <span className="inline-block h-2 w-2 rounded-full bg-gradient-to-br from-[#C66EE0] to-[#7DD3E0]" />
              Open Workbench
            </Link>
          </div>

          {activeGroups.length > 0 && (
            <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px]">
              <span className="uppercase tracking-[0.18em] text-[#D6D8D8]/70">Active in queue</span>
              {activeGroups.map((g, idx) => (
                <span key={g.id} className="inline-flex items-center gap-2">
                  {idx > 0 && <span className="text-[#D6D8D8]/72">·</span>}
                  <EntityLink
                    kind="threat_group"
                    id={g.id}
                    className="text-[#D6D8D8] hover:underline underline-offset-2"
                  >
                    {g.name}
                  </EntityLink>
                  <span className="font-mono tabular-nums text-[#D6D8D8]/70">({g.count})</span>
                </span>
              ))}
            </div>
          )}

          {showMultiPartnerFilter && (
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setMultiPartnerOnly((v) => !v)}
                className={cn(
                  "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] font-medium transition-colors",
                  multiPartnerOnly
                    ? "border-[hsl(var(--brand-cyan))]/40 bg-[hsl(var(--brand-cyan))]/10 text-[hsl(var(--brand-cyan))]"
                    : "border-white/15 text-[#D6D8D8]/75 hover:border-white/25 hover:text-[#D6D8D8]"
                )}
              >
                <Building2 className="h-3.5 w-3.5" />
                {multiPartnerOnly
                  ? `Showing ≥${multiPartnerMin} of ${participantWorkspaces.length} partners`
                  : `Filter: ≥${multiPartnerMin} of ${participantWorkspaces.length} partners`}
              </button>
              <span className="text-[12px] text-[#D6D8D8]/72">
                {participantWorkspaces.length} active environment
                {participantWorkspaces.length === 1 ? "" : "s"}
              </span>
            </div>
          )}

          <WorkbenchScrollTable
            className="mt-6 max-h-[min(36rem,calc(100vh-22rem))]"
            innerClassName="p-2"
          >
            <div className="space-y-2">
              {visible.map(({ i }) => (
                <TriageRow key={i.id} indicator={i} />
              ))}
              {aboveFloor.length === 0 && !showSuppressed && indicators.length === 0 && (
                <EmptyState
                  icon={Inbox}
                  title="No indicators yet"
                  description="Connect a threat intel feed or submit indicators manually. Until data arrives, there's nothing to triage."
                  action={{
                    label: "Connect VirusTotal",
                    href: "/profile/integrations/setup",
                  }}
                />
              )}
              {aboveFloor.length === 0 && !showSuppressed && indicators.length > 0 && (
                <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.03] p-10 text-center">
                  <div className="text-[15px] font-medium text-[#D6D8D8]">Nothing relevant today.</div>
                  <p className="mx-auto mt-2 max-w-md text-[15px] text-[#D6D8D8]/70">
                    No indicators cleared the relevance floor for this analyst. Volume is shown but
                    never weighted — see Workbench for the full inventory.
                  </p>
                </div>
              )}
            </div>
          </WorkbenchScrollTable>

          {belowFloor.length > 0 && (
            <button
              onClick={() => setShowSuppressed((v) => !v)}
              className="mt-4 flex w-full items-center justify-between rounded-md border border-dashed border-white/15 bg-white/[0.02] px-4 py-3 text-[14px] text-[#D6D8D8]/70 transition-colors hover:border-white/20 hover:bg-white/[0.04]"
              aria-expanded={showSuppressed}
            >
              <span className="inline-flex items-center gap-2">
                <EyeIcon className="h-3.5 w-3.5 text-[#D6D8D8]/70" />
                <span>
                  <span className="font-mono tabular-nums text-[#D6D8D8]">{belowFloor.length}</span>{" "}
                  {belowFloor.length === 1 ? "indicator" : "indicators"} below the relevance floor
                  <span className="ml-1 text-[#D6D8D8]/78">
                    (≤ {(LIVE_RELEVANCE_FLOOR * 100).toFixed(0)})
                  </span>
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-[#D6D8D8]">
                {showSuppressed ? "Hide" : "Show all"}
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${showSuppressed ? "rotate-180" : ""}`}
                />
              </span>
            </button>
          )}
        </div>

        <aside className="space-y-6 lg:sticky lg:top-4 lg:max-h-[calc(100vh-6rem)] lg:self-start lg:overflow-y-auto lg:pr-1">
          <div className={dashboardCardClass("lg")}>
            <div className="text-[12px] uppercase tracking-[0.14em] text-[#D6D8D8]/78">
              Active intelligence requirements
            </div>
            <h3 className="mt-1 text-[16px] font-medium tracking-tight text-[#D6D8D8]">
              What you&apos;re looking for
            </h3>
            <div className="mt-4 space-y-2">
              {irs.filter((i) => i.active).map((ir) => {
                const tier = liveDashboardPriorityTier(ir.priority);
                const coverage = irCoverage[ir.id];
                return (
                  <Link
                    key={ir.id}
                    href="/intelligence/requirements"
                    className={cn("block rounded-md border p-3 transition-colors", tier.cardClass)}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={cn("text-[14px]", tier.titleClass)}>{ir.pir}</span>
                      <LiveDashboardPriorityChip priority={ir.priority} />
                    </div>
                    <p className={cn("mt-1 text-[13px] leading-relaxed line-clamp-2", tier.bodyClass)}>
                      {ir.description}
                    </p>
                    <LiveDashboardIRCoverageLine coverage={coverage} />
                  </Link>
                );
              })}
            </div>
          </div>

          <Link
            href="/intelligence/sources"
            className="flex items-center justify-between gap-2 rounded-md border border-white/10 bg-white/[0.02] px-3 py-2.5 text-[14px] transition-colors hover:border-white/20 hover:bg-white/[0.04]"
          >
            <span className="inline-flex items-center gap-2 text-[#D6D8D8]/70">
              <FileSearch className="h-3.5 w-3.5 text-[hsl(var(--brand-cyan))]" />
              <span>
                <span className="font-mono tabular-nums text-[#D6D8D8]">{sourceReliabilityChanges}</span>{" "}
                sources changed reliability this week
              </span>
            </span>
            <span className="text-[#D6D8D8]/78">→</span>
          </Link>

          <LiveDashboardCalibrationCard calibration={modelCalibration} />
          <LiveDashboardDisagreementCard
            disagreements={scoreDisagreements}
            onOpenIndicator={openIndicator}
          />
        </aside>
      </section>
    </div>
  );
}
