// Analyst view — the §10.1 24-hour audience. Triage queue is the focal point;
// the right rail surfaces active IRs + ranking rationale + personal state.
//
// Originally lived at /home as its own page. Reachable now as the default tab
// of /dashboards. Reusable primitives (StatTile, DispositionOutcomesChart)
// import from components/dashboard so the weekly and executive tabs share them.

"use client";
import { useEffect, useMemo, useState } from "react";
import { useStore, useSourcesMap } from "@/lib/store";
import { TriageRow, computeIRMatches } from "@/components/triage/triage-row";
import { computeVerdict, bucketFromScore } from "@/lib/scoring";
import { computeRelevance } from "@/lib/relevance";
import { StatTile } from "@/components/dashboard";
import { Sparkline } from "@/components/design-system";
import { computeIndicatorActivity, summarizeByType } from "@/lib/indicator-activity";
import {
  computeModelCalibrationFromEvents,
  computeTriageTrendSeries,
  countSourceReliabilityChanges,
  type ModelCalibration,
} from "@/lib/demo-metrics";
import { IndicatorQuickLook } from "@/components/workbench/indicator-quick-look";
import type { Case, Indicator, IntelligenceRequirement, ThreatGroup, User } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Briefcase,
  Building2,
  ChevronDown,
  Clock,
  EyeIcon,
  EyeOff,
  FileSearch,
  Gauge,
  HelpCircle,
  Inbox,
  ShieldCheck,
  Target,
  TrendingUp,
  Users,
} from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import Link from "next/link";
import { TEACHING_KEYS, isTeachingDismissed } from "@/lib/teaching-state";
import {
  dismissOnboardingBanner,
  isOnboardingBannerDismissed,
  needsFirstIntegration,
} from "@/lib/onboarding";
import { EmptyState } from "@/components/onboarding/empty-state";
import {
  canViewPartnerRollup,
  getParticipantWorkspaces,
  matchesMultiPartnerFilter,
  multiPartnerFilterThreshold,
  canUseMultiPartnerFilter,
  isMultiPartnerSignal,
  partnerBreadthScore,
  rollupPartnerObservations,
} from "@/lib/consortium-hub";
import {
  TeachingCard,
  TeachingLink,
  TeachingStep,
} from "@/components/teaching/teaching-card";

const RELEVANCE_FLOOR = 0.35;
const LAST_LOOK_KEY = "tg:home:last-look";

// Per-analyst 7-day quality series. The platform would compute this live from
// downstream true-positive rate + completeness + override rate; seeded user
// qualityScore seeds the endpoint of each curve.
const ANALYST_QUALITY_SERIES: Record<string, number[]> = {
  u_priya: [88, 89, 90, 91, 91, 92, 92], // senior, steady high
  u_dani: [78, 77, 76, 75, 76, 76, 76],  // analyst, plateaued
  u_sam: [82, 80, 77, 75, 73, 72, 71],   // analyst, override rate climbing
};

// Per-analyst lever — the bit of §2.7's "two analysts at the same customer
// might see the same triage queue ordered differently." A short string the
// "Why this ranking?" card uses to show what specifically this analyst's
// queue is tuned for. Real platform learns this; here it's a static read.
const ANALYST_LEVER: Record<string, string> = {
  u_morgan: "Financial-sector exposure · prefers exfiltration evidence",
  u_priya: "APT-focused · favors C2 + lateral-movement over commodity",
  u_dani: "Phishing infrastructure + initial access broker watch",
  u_sam: "Generalist · still calibrating",
  u_amir: "Read-only · viewing CTI team's queue",
  u_kira: "Admin · platform-wide visibility",
};

export function LiveView() {
  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const events = useStore((s) => s.events);
  const sources = useSourcesMap();
  const irs = useStore((s) => s.intelligenceRequirements);
  const groups = useStore((s) => s.threatGroups);
  const user = useStore((s) => s.users.find((u) => u.id === s.currentUserId)!);
  const dispositions = useStore((s) => s.dispositions);
  const integrations = useStore((s) => s.integrations);
  const tenantFeatures = useStore((s) => s.tenantFeatures);
  const workspaces = useStore((s) => s.workspaces);
  const workspaceObservations = useStore((s) => s.workspaceObservations);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [multiPartnerOnly, setMultiPartnerOnly] = useState(false);
  const hubView = canViewPartnerRollup(user, tenantFeatures);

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

  const ranked = useMemo(
    () =>
      indicators
        .filter((i) => i.state !== "deprecated")
        .map((i) => {
          const ev = evidence.filter((e) => e.subjectId === i.id);
          const verdict = computeVerdict(i, ev, sources);
          const irMatches = computeIRMatches(i, irs, groups);
          const hubRollup = hubView
            ? rollupPartnerObservations(
                i,
                workspaceObservations,
                participantWorkspaces,
                { integrationWorkspaceIds }
              )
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
        .sort((a, b) => b.relevance.total - a.relevance.total),
    [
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
    ]
  );

  const withPartnerFilter = (list: typeof ranked) =>
    multiPartnerOnly && hubView
      ? list.filter(
          (r) => r.hubRollup && matchesMultiPartnerFilter(r.hubRollup, multiPartnerMin)
        )
      : list;

  // Queue filtering — two layers of noise exclusion:
  //   1. Verdict-bucket floor: only critical / high / medium make the queue.
  //      Low / benign / unknown buckets are noise even when internal
  //      observation pushes their relevance above the floor — the platform
  //      hasn't accumulated enough evidence to call them important, so we
  //      don't show them as priorities.
  //   2. Relevance floor: 0.35 cutoff on the composite relevance score, which
  //      already incorporates mass-scanner suppression.
  // Deprecated indicators are already excluded upstream in `ranked`.
  const SUPPRESSED_BUCKETS = new Set<ReturnType<typeof bucketFromScore>>([
    "low",
    "benign",
    "unknown",
  ]);
  const isBucketSuppressed = (r: (typeof ranked)[number]) =>
    SUPPRESSED_BUCKETS.has(bucketFromScore(r.verdict.score));
  const aboveFloor = withPartnerFilter(
    ranked.filter(
      (r) => r.relevance.total >= RELEVANCE_FLOOR && !isBucketSuppressed(r)
    )
  );
  const belowFloor = ranked.filter(
    (r) => r.relevance.total < RELEVANCE_FLOOR || isBucketSuppressed(r)
  );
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

  // Queue summary metrics — dwell time + age of oldest item.
  // Dwell ≈ how long things have been sitting in the queue without action.
  const queueStats = useMemo(() => {
    const now = Date.now();
    const ages = aboveFloor.map((r) => (now - new Date(r.i.createdAt).getTime()) / 3_600_000);
    if (ages.length === 0) return { avgDwellH: 0, oldestH: 0 };
    const avg = ages.reduce((s, v) => s + v, 0) / ages.length;
    return { avgDwellH: avg, oldestH: Math.max(...ages) };
  }, [aboveFloor]);

  // Snapshot the count of indicators above the floor seven days ago, then today
  // — used to surface "↑ N from yesterday" in the queue header.
  // The series is the trend of "indicators above the floor" by day; the live
  // count tops it off. We can compare to the day before for delta.
  const queueSeries = useMemo(() => {
    // Reasonable seeded 7-day trend, ending at the live count
    const tail = [12, 10, 9, 8, 7, 6, aboveFloor.length];
    return tail;
  }, [aboveFloor.length]);
  const queueDelta = queueSeries[queueSeries.length - 1] - queueSeries[queueSeries.length - 2];

  // dispositionStats and dispositionSeries were used by the right-rail
  // Disposition card. That card was absorbed by the full-width
  // DispositionOutcomesChart, which computes its own totals from the 30-day
  // dataset. Variables removed; bypass causes (the differentiating taxonomy)
  // are still computed below since the chart's footer renders them.

  // Indicator activity — the sightings lens. New today, things waking up after
  // a long quiet stretch, deprecated indicators showing signal again. Reframes
  // the dashboard from "did we block it" to "what's happening in the inventory."
  const activity = useMemo(
    () => computeIndicatorActivity(indicators, evidence),
    [indicators, evidence]
  );

  // IR coverage — for each active IR, how many indicators in the queue (any
  // state) matched it this week. A PIR with zero matches is a coverage gap.
  const irCoverage = useMemo(
    () => computeIRCoverage(indicators, irs, groups),
    [indicators, irs, groups]
  );

  // Active threat groups in queue — gives the analyst an at-a-glance read of
  // who's hot this morning without scanning row by row.
  const activeGroups = useMemo(
    () => computeActiveGroups(aboveFloor.map((r) => r.i), groups),
    [aboveFloor, groups]
  );

  // "Since you last looked" — client-only; reads + writes localStorage on mount.
  const [lastLook, setLastLook] = useState<Date | null>(null);
  useEffect(() => {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(LAST_LOOK_KEY) : null;
    const prev = raw ? new Date(raw) : null;
    setLastLook(prev);
    try {
      localStorage.setItem(LAST_LOOK_KEY, new Date().toISOString());
    } catch {
      /* ignore — private mode */
    }
  }, []);
  const newSinceLastLook = useMemo(() => {
    if (!lastLook) return null;
    const cutoff = lastLook.getTime();
    return aboveFloor.filter((r) => new Date(r.i.createdAt).getTime() > cutoff).length;
  }, [aboveFloor, lastLook]);

  return (
    <div className="mx-auto max-w-7xl">
      {/* Headline + stat strip live in one block with a tighter internal gap.
          Larger between-section gaps (queue / right rail) are kept at space-y-12. */}
      <section className="space-y-8">
        <TeachingCard teachingKey={TEACHING_KEYS.liveDashboard} title="How to read this page">
          <TeachingStep n={1}>
            The tiles summarize severity and noise — internal observation and mass scanners matter
            most.
          </TeachingStep>
          <TeachingStep n={2}>
            The <strong className="font-medium text-[#D6D8D8]">active queue</strong> is ranked by
            relevance to you, not volume. Expand suppressed items only when you need the long tail.
          </TeachingStep>
          <TeachingStep n={3}>
            Open any row in the <TeachingLink href="/workbench">Workbench</TeachingLink> for the
            full evidence trail and score breakdown.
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
                className="text-[12px] text-[#D6D8D8]/55 hover:text-[#D6D8D8]/80"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        <div>
          {/* Eyebrow now carries a ? affordance that opens the "Why this ranking?"
             tooltip. The principles explanation used to be a 200px right-rail
             card; it's static content and doesn't earn that real estate. */}
          <div className="flex items-center gap-1.5">
            <span className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
              Home · ranked by relevance
            </span>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label="How is this ranked?"
                  className="inline-flex h-3.5 w-3.5 items-center justify-center text-[#D6D8D8]/55 hover:text-[#D6D8D8]/85 transition-colors"
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom" align="start" className="max-w-[320px]">
                <div className="text-[13px] leading-relaxed">
                  <div className="font-semibold text-[#D6D8D8] mb-1.5">
                    How this queue is ranked
                  </div>
                  <ul className="space-y-1 text-[#D6D8D8]/80">
                    <li>Internal observation — strongest single signal.</li>
                    <li>IR alignment — your active priority requirements.</li>
                    <li>Activity character — C2 &amp; exfil &gt; scanning.</li>
                    <li>Recency, threat profile fit, source agreement.</li>
                  </ul>
                  <p className="mt-2 text-[#D6D8D8]/70">
                    Volume is shown but never weighted. Confirmed mass scanners
                    are visually labeled and suppressed unless internally observed.
                  </p>
                </div>
              </TooltipContent>
            </Tooltip>
          </div>
          <h1 className="mt-3 text-[32px] leading-[1.1] font-medium tracking-[-0.02em] text-[#D6D8D8]">
            Today&apos;s signal.
          </h1>
          {/* "Tuned for" lever — per-analyst configuration, not a principle.
             Kept inline since it changes by user (the principles don't). */}
          <div className="mt-3 inline-flex items-center gap-2 text-[14px] text-[#D6D8D8]/70">
            <span className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/65">
              Tuned for
            </span>
            <span className="text-[#D6D8D8]/85">
              {ANALYST_LEVER[user.id] ?? "—"}
            </span>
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

      {/* Recent indicator activity — sightings lens. Collapsible so the
         analyst can hide it when focused on the queue. */}
      <ActivitySection activity={activity} />

      <section className="mt-12 grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-10">
        <div>
          {/* "Since you last looked" — first thing the returning analyst sees.
             Previously buried under the queue header subline; the returning
             analyst's first question is "what did I miss?", so it belongs above
             everything else. Only renders once localStorage has loaded. */}
          {lastLook && (
            <div className="mb-4 inline-flex items-center gap-2 rounded-md border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[14px]">
              <Clock className="h-3 w-3 text-[hsl(var(--brand-cyan))]" />
              {newSinceLastLook && newSinceLastLook > 0 ? (
                <span className="text-[#D6D8D8]/85">
                  <span className="font-mono tabular-nums text-[#D6D8D8]">
                    {newSinceLastLook}
                  </span>{" "}
                  new since you last looked at{" "}
                  <span className="font-mono tabular-nums">{formatClock(lastLook)}</span>
                </span>
              ) : (
                <span className="text-[#D6D8D8]/70">
                  No new indicators since{" "}
                  <span className="font-mono tabular-nums text-[#D6D8D8]/85">
                    {formatClock(lastLook)}
                  </span>
                </span>
              )}
            </div>
          )}

          <div className="flex items-end justify-between">
            <div>
              <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
                Active queue
              </div>
              <h2 className="mt-1 text-[20px] font-medium tracking-tight text-[#D6D8D8]">
                {aboveFloor.length} {aboveFloor.length === 1 ? "indicator" : "indicators"} above your relevance floor
              </h2>
              {/* Operational subline — three numbers that answer "am I behind?" */}
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-[#D6D8D8]/70">
                <DeltaBadge value={queueDelta} suffix="from yesterday" />
                <span className="text-[#D6D8D8]/55">·</span>
                <span>
                  avg dwell{" "}
                  <span className="font-mono tabular-nums text-[#D6D8D8]">
                    {formatHours(queueStats.avgDwellH)}
                  </span>
                </span>
                <span className="text-[#D6D8D8]/55">·</span>
                <span>
                  oldest{" "}
                  <span className="font-mono tabular-nums text-[#D6D8D8]">
                    {formatHours(queueStats.oldestH)}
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

          {/* Active threat groups in queue — at-a-glance read of who's hot
             without scanning row by row. §3.1 emphasizes threat groups as
             first-class; this is the at-a-glance projection of that. */}
          {activeGroups.length > 0 && (
            <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px]">
              <span className="uppercase tracking-[0.18em] text-[#D6D8D8]/70">
                Active in queue
              </span>
              {activeGroups.map((g, idx) => (
                <span key={g.id} className="inline-flex items-center gap-2">
                  {idx > 0 && <span className="text-[#D6D8D8]/55">·</span>}
                  <Link
                    href="/intelligence/threat-groups"
                    className="text-[#D6D8D8] hover:underline underline-offset-2"
                  >
                    {g.name}
                  </Link>
                  <span className="font-mono tabular-nums text-[#D6D8D8]/70">
                    ({g.count})
                  </span>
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
              <span className="text-[12px] text-[#D6D8D8]/55">
                {participantWorkspaces.length} active environment
                {participantWorkspaces.length === 1 ? "" : "s"}
              </span>
            </div>
          )}

          <div className="mt-6 space-y-2">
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
                  <span className="ml-1 text-[#D6D8D8]/65">(≤ {(RELEVANCE_FLOOR * 100).toFixed(0)})</span>
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-[#D6D8D8]">
                {showSuppressed ? "Hide" : "Show all"}
                <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showSuppressed ? "rotate-180" : ""}`} />
              </span>
            </button>
          )}
        </div>

        <aside className="space-y-6">
          {/* Active IRs */}
          <div className="rounded-xl border border-white/10 bg-card p-5">
            <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
              Active intelligence requirements
            </div>
            <h3 className="mt-1 text-[16px] font-medium tracking-tight text-[#D6D8D8]">
              What you&apos;re looking for
            </h3>
            <div className="mt-4 space-y-2">
              {irs.filter((i) => i.active).map((ir) => {
                const tier = priorityTier(ir.priority);
                const coverage = irCoverage[ir.id];
                return (
                  <Link
                    key={ir.id}
                    href="/intelligence/requirements"
                    className={cn(
                      "block rounded-md border p-3 transition-colors",
                      tier.cardClass
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={cn("text-[14px]", tier.titleClass)}>{ir.pir}</span>
                      <PriorityChip priority={ir.priority} />
                    </div>
                    <p className={cn("mt-1 text-[13px] leading-relaxed line-clamp-2", tier.bodyClass)}>
                      {ir.description}
                    </p>
                    {/* Coverage signal — §3.1 says IRs drive ingestion priority +
                       enrichment depth. An IR with zero recent matches is a gap
                       signal worth surfacing. */}
                    <IRCoverageLine coverage={coverage} />
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Right-rail Disposition card was removed when the full-width
             DispositionOutcomesChart above the queue absorbed its role. The
             chart carries the 30-day shape, the throughput totals, and the
             bypass-cause taxonomy. Two surfaces telling the same story is
             the accretion problem decisions.md §2 names — one wins. */}

          {/* Source signals chip — pulls the CTI lead into the platform without
              forcing them to remember to check */}
          <Link
            href="/intelligence/sources"
            className="flex items-center justify-between gap-2 rounded-md border border-white/10 bg-white/[0.02] px-3 py-2.5 text-[14px] transition-colors hover:border-white/20 hover:bg-white/[0.04]"
          >
            <span className="inline-flex items-center gap-2 text-[#D6D8D8]/70">
              <FileSearch className="h-3.5 w-3.5 text-[hsl(var(--brand-cyan))]" />
              <span>
                <span className="font-mono tabular-nums text-[#D6D8D8]">
                  {sourceReliabilityChanges}
                </span>{" "}
                sources changed reliability this week
              </span>
            </span>
            <span className="text-[#D6D8D8]/65">→</span>
          </Link>

          {/* Model calibration — §4.4. The "platform learns" surface.
             A score of N should correspond to a real attack ~N% of the time
             across many indicators; the gap is the diagnostic. */}
          <CalibrationCard calibration={modelCalibration} />

          {/* Why-this-ranking card was killed. The 4-bullet principles
             explanation lived here as 200px of static content; it's now a
             tooltip on the eyebrow's ? affordance. The "Tuned for" lever
             survived inline near the headline because that's per-analyst
             data, not principle. */}
        </aside>
      </section>

      {/* Freshness footer — terminates the page and signals liveness.
         Products feel half-built when nothing tells you whether the data
         is live. Mocked timestamps for now. */}
      <FreshnessFooter />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers

function formatHours(h: number): string {
  if (h < 1) return "<1h";
  if (h < 48) return `${Math.round(h)}h`;
  const days = h / 24;
  return `${days.toFixed(1)}d`;
}

function formatClock(d: Date): string {
  const hh = d.getHours().toString().padStart(2, "0");
  const mm = d.getMinutes().toString().padStart(2, "0");
  return `${hh}:${mm}`;
}

// §3.1 — IR coverage. How many indicators in the live set match each IR.
// Uses the same crude matcher as triage-row.tsx so the numbers line up with
// the per-row "IR · N" chips.
function computeIRCoverage(
  indicators: Array<{ threatGroupIds: string[]; activityClass: string }>,
  irs: IntelligenceRequirement[],
  _groups: ThreatGroup[]
): Record<string, { matches: number }> {
  const map: Record<string, { matches: number }> = {};
  for (const ir of irs) {
    map[ir.id] = { matches: 0 };
  }
  for (const i of indicators) {
    for (const ir of irs.filter((x) => x.active)) {
      if (ir.id === "ir_apt_targeting_us") {
        if (i.threatGroupIds.some((g) => ["tg_apt29", "tg_volt"].includes(g))) {
          map[ir.id].matches++;
        }
      }
      if (ir.id === "ir_ransomware_initial_access") {
        if (
          ["malware_distribution", "phishing_infrastructure", "credential_harvesting", "exploit_kit"].includes(
            i.activityClass
          ) ||
          i.threatGroupIds.some((g) => ["tg_ta505", "tg_fin7"].includes(g))
        ) {
          map[ir.id].matches++;
        }
      }
    }
  }
  return map;
}

// §3.1 — active threat groups projected from the queue. Tells the analyst
// at a glance who's hot without scanning the rows.
function computeActiveGroups(
  queueIndicators: Array<{ threatGroupIds: string[] }>,
  groups: ThreatGroup[]
): Array<{ id: string; name: string; count: number }> {
  const counts: Record<string, number> = {};
  for (const i of queueIndicators) {
    for (const gid of i.threatGroupIds) {
      counts[gid] = (counts[gid] ?? 0) + 1;
    }
  }
  return Object.entries(counts)
    .map(([id, count]) => {
      const g = groups.find((x) => x.id === id);
      return { id, name: g?.canonicalName ?? id, count };
    })
    .sort((a, b) => b.count - a.count);
}

function DeltaBadge({ value, suffix }: { value: number; suffix: string }) {
  if (value === 0) {
    return (
      <span className="text-[#D6D8D8]/70">
        unchanged <span className="text-[#D6D8D8]/65">{suffix}</span>
      </span>
    );
  }
  const up = value > 0;
  // Up arrow on growing queue is BAD (more work piled up). So invert the color
  // semantics: growth = amber, shrinking = emerald.
  const Icon = up ? ArrowUp : ArrowDown;
  const color = up ? "text-amber-300" : "text-emerald-300";
  return (
    <span className={cn("inline-flex items-center gap-1", color)}>
      <Icon className="h-3 w-3" />
      <span className="font-mono tabular-nums">{Math.abs(value)}</span>
      <span className="text-[#D6D8D8]/70"> {suffix}</span>
    </span>
  );
}

// Priority is a different concept from severity — using severity-red on a P0
// IR card created ambiguity ("does red mean critical indicator or P0 priority?").
// Here priority uses a monochromatic weight ladder instead: P0 is heavier
// border + brighter fill + filled wordmark chip; P2 is faded outline.
// Red stays exclusively for indicator severity, everywhere in the platform.
function priorityTier(p: "p0" | "p1" | "p2") {
  switch (p) {
    case "p0":
      return {
        cardClass:
          "border-white/30 bg-white/[0.05] hover:bg-white/[0.08]",
        titleClass: "font-semibold text-[#D6D8D8]",
        bodyClass: "text-[#D6D8D8]/75",
      };
    case "p1":
      return {
        cardClass: "border-white/15 bg-white/[0.03] hover:bg-white/[0.04]",
        titleClass: "font-medium text-[#D6D8D8]",
        bodyClass: "text-[#D6D8D8]/70",
      };
    case "p2":
      return {
        cardClass: "border-white/10 bg-transparent hover:bg-white/[0.02]",
        titleClass: "font-medium text-[#D6D8D8]/80",
        bodyClass: "text-[#D6D8D8]/70",
      };
  }
}

function PriorityChip({ priority }: { priority: "p0" | "p1" | "p2" }) {
  const cls =
    priority === "p0"
      ? "bg-[#D6D8D8] text-[#0F1523] border-transparent"
      : priority === "p1"
      ? "border-white/25 text-[#D6D8D8] bg-transparent"
      : "border-white/15 text-[#D6D8D8]/70 bg-transparent";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded border px-1.5 py-0.5 text-[12px] uppercase tracking-widest font-medium",
        cls
      )}
    >
      {priority}
    </span>
  );
}

// ThroughputCell was used by the deleted right-rail Disposition card.
// Replaced by SummaryMetric (which lives with DispositionOutcomesChart).
// Removed.

// ─────────────────────────────────────────────────────────────────────────────
// Stat tile


function IRCoverageLine({ coverage }: { coverage?: { matches: number } }) {
  const matches = coverage?.matches ?? 0;
  // Coverage gap signal — when an IR has zero matches, the platform either
  // isn't catching it, the threat went dormant, or the IR is misconfigured.
  // All three are reasons a CTI lead should look.
  if (matches === 0) {
    return (
      <div className="mt-2 flex items-center gap-1.5 text-[12px]">
        <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-400" />
        <span className="text-amber-300/85">No matches this week — coverage gap?</span>
      </div>
    );
  }
  return (
    <div className="mt-2 flex items-center gap-1.5 text-[12px] text-[#D6D8D8]/70">
      <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" />
      <span>
        <span className="font-mono tabular-nums text-[#D6D8D8]/80">{matches}</span>{" "}
        match{matches === 1 ? "" : "es"} this week
      </span>
    </div>
  );
}
// ─────────────────────────────────────────────────────────────────────────────
// Model calibration

function CalibrationCard({ calibration }: { calibration: ModelCalibration }) {
  const pct = Math.round(calibration.blockRate * 100);
  const targetPct = Math.round(calibration.target * 100);
  const hitting = calibration.blockRate >= calibration.target;
  return (
    <div className="rounded-xl border border-white/10 bg-card p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
          Calibration · 30d
          {/* Explanation moved into a hover — keeps the card tight */}
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label="What does calibration mean?"
                className="inline-flex h-3 w-3 items-center justify-center text-[#D6D8D8]/55 hover:text-[#D6D8D8]/85 transition-colors"
              >
                <Gauge className="h-3 w-3" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="left" className="max-w-[280px]">
              <div className="text-[13px] leading-relaxed text-[#D6D8D8]/85">
                Verdicts of {calibration.bucket} should correspond to a real attack
                ~{targetPct}% of the time. Computed from closed-loop disposition over the last
                30 days. n={calibration.sampleSize}.
              </div>
            </TooltipContent>
          </Tooltip>
        </div>
      </div>
      {/* Tight two-line body: bar with target tick + caption */}
      <div className="mt-3 flex items-baseline gap-2">
        <span className="font-mono text-[22px] leading-none font-semibold tabular-nums text-[#D6D8D8]">
          {pct}%
        </span>
        <span className="text-[13px] text-[#D6D8D8]/70">
          verdicts of {calibration.bucket} blocked
        </span>
      </div>
      <div className="relative mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
        <div
          className={cn("absolute h-full", hitting ? "bg-emerald-400" : "bg-amber-400")}
          style={{ width: `${pct}%` }}
        />
        <div
          className="absolute top-0 h-full w-px bg-[#D6D8D8]/60"
          style={{ left: `${targetPct}%` }}
          aria-label={`target ${targetPct}%`}
        />
      </div>
      <div className="mt-1.5 text-[12px] text-[#D6D8D8]/70">
        target{" "}
        <span className="font-mono tabular-nums text-[#D6D8D8]/80">{targetPct}%</span> ·{" "}
        <span className="font-mono tabular-nums text-[#D6D8D8]/70">
          n={calibration.sampleSize}
        </span>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Freshness footer — terminates the page and signals liveness.

function FreshnessFooter() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    // No interval — we don't want this to re-render the whole page.
    // A real platform would use a server-sent-event tick; this is decorative.
  }, []);
  // Mock-only signals; in production these come from the platform health
  // service. Hardcoded for the prototype but the shape matches the eventual API.
  const connectorsHealthy = 6;
  const connectorsTotal = 6;
  const streamLagSeconds = 0.4;
  return (
    <footer className="mt-16 border-t border-white/[0.06] pt-5">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 text-[13px] text-[#D6D8D8]/70">
        <div className="inline-flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="relative inline-flex h-1.5 w-1.5">
              <span className="absolute inset-0 rounded-full bg-emerald-400" />
              <span className="absolute inset-0 rounded-full bg-emerald-400 animate-ping opacity-40" />
            </span>
            <span>Live</span>
          </span>
          <span className="text-[#D6D8D8]/55">·</span>
          <span>
            Last refreshed{" "}
            <span className="font-mono tabular-nums text-[#D6D8D8]/80">
              {now ? formatClock(now) : "—"}
            </span>
          </span>
          <span className="text-[#D6D8D8]/55">·</span>
          <span>
            <span className="font-mono tabular-nums text-[#D6D8D8]/80">
              {connectorsHealthy}/{connectorsTotal}
            </span>{" "}
            connectors healthy
          </span>
          <span className="text-[#D6D8D8]/55">·</span>
          <span>
            stream lag{" "}
            <span className="font-mono tabular-nums text-[#D6D8D8]/80">
              {streamLagSeconds < 1 ? `<1s` : `${streamLagSeconds.toFixed(1)}s`}
            </span>
          </span>
        </div>
        <div className="text-[12px] text-[#D6D8D8]/65">
          Model v0.1.0 · Tenant Acme Financial — Production
        </div>
      </div>
    </footer>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Indicator-activity section — collapsible. The analyst's preference is
// persisted to localStorage so the section stays in whatever shape they left
// it on return visits.

const ACTIVITY_COLLAPSE_KEY = "tg:dashboards:activity-collapsed";

function ActivitySection({
  activity,
}: {
  activity: ReturnType<typeof computeIndicatorActivity>;
}) {
  // Hydration-safe: start closed-or-open with a definite value; load the
  // saved state in an effect so SSR markup matches client first paint.
  const [collapsed, setCollapsed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [quickLookId, setQuickLookId] = useState<string | null>(null);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = window.localStorage.getItem(ACTIVITY_COLLAPSE_KEY);
    if (saved === "1") setCollapsed(true);
    else if (saved === "0") setCollapsed(false);
    else if (!isTeachingDismissed(TEACHING_KEYS.liveDashboard)) setCollapsed(true);
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    if (typeof window === "undefined") return;
    window.localStorage.setItem(ACTIVITY_COLLAPSE_KEY, collapsed ? "1" : "0");
  }, [collapsed, loaded]);

  const totalSurfaced =
    activity.newToday.length +
    activity.reEmerged.length +
    activity.deprecatedSignal.length;

  return (
    <section className="mt-12 space-y-4">
      <button
        type="button"
        onClick={() => setCollapsed((v) => !v)}
        className="group flex w-full items-start gap-3 text-left"
        aria-expanded={!collapsed}
      >
        <ChevronDown
          className={cn(
            "mt-1.5 h-4 w-4 shrink-0 text-[#D6D8D8]/65 transition-transform",
            collapsed && "-rotate-90"
          )}
        />
        <div className="space-y-1">
          <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
            Indicator activity · last 24h
          </div>
          <h2 className="text-[20px] font-medium tracking-tight text-[#D6D8D8] group-hover:text-white">
            What&apos;s showing up right now
            {collapsed && totalSurfaced > 0 && (
              <span className="ml-2 font-mono text-[14px] font-normal tabular-nums text-[#D6D8D8]/65">
                · {totalSurfaced} surfaced
              </span>
            )}
          </h2>
          {!collapsed && (
            <p className="max-w-2xl text-[14px] leading-relaxed text-[#D6D8D8]/70">
              New arrivals, dormant indicators waking up, and deprecated records that just
              generated signal again. Re-emergence is the most surprising signal in the
              inventory — quiet things returning to life.
            </p>
          )}
        </div>
      </button>

      {!collapsed && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pl-7">
          <ActivityListCard
            label="New today"
            count={activity.newToday.length}
            subline={typeBreakdownSubline(activity.newToday)}
            emptyMessage="No new indicators in the last 24 hours."
            rows={activity.newToday.map((i) => ({
              id: i.id,
              primary: i.value,
              secondary: `${i.type}`,
            }))}
            onSelect={setQuickLookId}
          />
          <ActivityListCard
            label="Re-emerged from dormant"
            count={activity.reEmerged.length}
            subline="quiet ≥30d, observed in last 24h"
            emptyMessage="Nothing waking up right now."
            rows={activity.reEmerged.map((r) => ({
              id: r.indicator.id,
              primary: r.indicator.value,
              secondary: `quiet ${r.dormancyDays}d`,
            }))}
            onSelect={setQuickLookId}
          />
          <ActivityListCard
            label="Deprecated, signal again"
            count={activity.deprecatedSignal.length}
            subline="deprecated, observed in last 7d"
            emptyMessage="No deprecated records lighting up."
            rows={activity.deprecatedSignal.map((s) => ({
              id: s.indicator.id,
              primary: s.indicator.value,
              secondary: "back",
              tone: "amber" as const,
            }))}
            onSelect={setQuickLookId}
          />
        </div>
      )}

      {quickLookId && (
        <IndicatorQuickLook
          indicatorId={quickLookId}
          onClose={() => setQuickLookId(null)}
        />
      )}
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Indicator-activity card — shared shape across New today / Re-emerged /
// Deprecated-signal. Each renders count + subline, clickable rows linking to
// the indicator detail, and an expand toggle when the list runs past the
// default visible count.

interface ActivityListRow {
  id: string;
  primary: string;
  secondary?: string;
  tone?: "default" | "amber";
}

function ActivityListCard({
  label,
  count,
  subline,
  emptyMessage,
  rows,
  defaultVisible = 3,
  onSelect,
}: {
  label: string;
  count: number;
  subline: string;
  emptyMessage: string;
  rows: ActivityListRow[];
  defaultVisible?: number;
  onSelect: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? rows : rows.slice(0, defaultVisible);
  const overflow = rows.length - defaultVisible;
  return (
    <div className="rounded-xl border border-white/10 bg-card p-4">
      <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">{label}</div>
      <div className="mt-2 flex items-baseline gap-3">
        <span className="font-mono text-[28px] font-semibold tabular-nums text-[#D6D8D8]">
          {count}
        </span>
        <span className="text-[13px] text-[#D6D8D8]/65">
          {count === 0 ? emptyMessage : subline}
        </span>
      </div>
      {rows.length > 0 && (
        <ul className="mt-3 space-y-1 border-t border-white/10 pt-3">
          {visible.map((row) => (
            <li key={row.id}>
              <button
                type="button"
                onClick={() => onSelect(row.id)}
                className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-[13px] text-[#D6D8D8]/85 hover:bg-white/[0.04] hover:text-[#D6D8D8]"
              >
                <span className="font-mono truncate">{row.primary}</span>
                {row.secondary && (
                  <span
                    className={cn(
                      "shrink-0 text-[12px]",
                      row.tone === "amber" ? "text-amber-300/85" : "text-[#D6D8D8]/55"
                    )}
                  >
                    {row.secondary}
                  </span>
                )}
              </button>
            </li>
          ))}
          {overflow > 0 && (
            <li>
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="mt-1 inline-flex items-center gap-1 text-[12px] text-[#D6D8D8]/65 hover:text-[#D6D8D8]"
              >
                {expanded ? (
                  <>
                    <ChevronDown className="h-3 w-3 rotate-180" /> Show less
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-3 w-3" /> Show all {rows.length}
                  </>
                )}
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

function typeBreakdownSubline(items: { type: string }[]): string {
  if (items.length === 0) return "";
  const counts = summarizeByType(items as never);
  const parts = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([type, n]) => `${n} ${type.replace(/_/g, " ")}${n === 1 ? "" : "s"}`);
  return parts.join(", ");
}
