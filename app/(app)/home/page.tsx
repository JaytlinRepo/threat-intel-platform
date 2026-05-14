// Home — the morning surface. Status and orientation.
// Focal point: the triage queue. Right rail: active IRs + ranking rationale.
// Everything is glanceable and clickable; clicks land in Workbench or Intelligence.

"use client";
import { useEffect, useMemo, useState } from "react";
import { useStore, useSourcesMap } from "@/lib/store";
import { TriageRow, computeIRMatches } from "@/components/triage/triage-row";
import { computeVerdict, bucketFromScore } from "@/lib/scoring";
import { computeRelevance } from "@/lib/relevance";
import { Sparkline } from "@/components/design-system";
import type { Case, Disposition, Indicator, IntelligenceRequirement, ThreatGroup, User } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Briefcase,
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

const RELEVANCE_FLOOR = 0.35;
const LAST_LOOK_KEY = "tg:home:last-look";

// 7-day trajectory per metric. Module-scope so values are stable across renders
// (no hydration mismatch from random generation inside render). Oldest → newest.
// Series shapes deliberately chosen so different tiles surface different
// framings — some "vs yesterday", some "over 7 days", some flat.
const TREND_SERIES: Record<string, number[]> = {
  critical: [4, 5, 6, 6, 5, 3, 2],   // moved yesterday → vs-yesterday framing
  high: [3, 3, 4, 4, 3, 2, 2],       // flat day, week-down → 7-day framing
  internal: [2, 2, 2, 3, 3, 3, 3],   // flat day, week-up → 7-day framing (good)
  scanner: [2, 2, 1, 1, 1, 1, 1],    // flat day, week-down → 7-day framing
  muted: [3, 3, 4, 5, 4, 4, 4],      // flat day, week-up → 7-day framing (bad)
};

// Mock counts for surfaces we don't have live data for yet.
const MOCK_SOURCE_CHANGES = 2; // sources whose reliability changed this week
const MOCK_FALSE_POSITIVES = 3; // mock count for the closed-loop card

// Per-analyst 7-day quality series. The platform would compute this live from
// downstream true-positive rate + completeness + override rate; here we mock
// the curve so the CTI Lead's team-quality card can show real-looking trends.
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

// Model calibration — §4.4's "a score of 90 should correspond to a real attack
// ~90% of the time across many indicators." Live platform tracks this from
// closed-loop disposition. Mock for now.
const MOCK_CALIBRATION = {
  bucket: "80+",
  blockRate: 0.84,
  target: 0.8,
  sampleSize: 47, // indicators of score ≥ 80 disposed in the last 30 days
};

export default function HomePage() {
  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const sources = useSourcesMap();
  const irs = useStore((s) => s.intelligenceRequirements);
  const groups = useStore((s) => s.threatGroups);
  const user = useStore((s) => s.users.find((u) => u.id === s.currentUserId)!);
  const dispositions = useStore((s) => s.dispositions);

  const ranked = indicators
    .filter((i) => i.state !== "deprecated")
    .map((i) => {
      const ev = evidence.filter((e) => e.subjectId === i.id);
      const verdict = computeVerdict(i, ev, sources);
      const irMatches = computeIRMatches(i, irs, groups);
      const relevance = computeRelevance({
        indicator: i,
        verdict,
        activeIRs: irs.filter((ir) => ir.active),
        analyst: user,
        irMatches,
        assetCriticality: i.activityClass === "c2" ? 0.9 : 0.5,
        threatGroupFit: i.threatGroupIds.length > 0 ? 0.85 : 0.2,
        sourceAgreement: 0.6,
      });
      return { i, verdict, relevance };
    })
    .sort((a, b) => b.relevance.total - a.relevance.total);

  const aboveFloor = ranked.filter((r) => r.relevance.total >= RELEVANCE_FLOOR);
  const belowFloor = ranked.filter((r) => r.relevance.total < RELEVANCE_FLOOR);
  const [showSuppressed, setShowSuppressed] = useState(false);
  const visible = showSuppressed ? ranked : aboveFloor;

  const critical = aboveFloor.filter((r) => bucketFromScore(r.verdict.score) === "critical").length;
  const high = aboveFloor.filter((r) => bucketFromScore(r.verdict.score) === "high").length;
  const internal = aboveFloor.filter((r) => r.i.internalObservation).length;
  const massScanners = aboveFloor.filter((r) => r.i.isMassScanner).length;
  const lowConfidence = aboveFloor.filter((r) => r.verdict.flaggedLowConfidence).length;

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

  // Top bypass causes — §2.3 / §5.5. The platform auto-categorizes bypass
  // causes, and that taxonomy IS the closed-loop differentiator. Surface
  // the top causes inline rather than burying them behind a link.
  const topBypassCauses = useMemo(() => computeTopBypassCauses(dispositions), [dispositions]);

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

  // CTI Lead's team — analysts on the same team as the current user.
  // Surfaces team-quality card; absent for analyst / viewer roles.
  const allUsers = useStore((s) => s.users);
  const showTeamQuality = user.role === "cti_lead" || user.role === "admin";
  const teamAnalysts = useMemo(() => {
    if (!showTeamQuality) return [];
    return allUsers.filter(
      (u) =>
        u.team === user.team &&
        (u.role === "analyst" || u.role === "senior_analyst") &&
        u.qualityScore !== undefined
    );
  }, [allUsers, user, showTeamQuality]);

  // Personal-state surface — "Your work" card. Same card for every user;
  // the data inside it reacts to who's logged in. Per docs/decisions.md, this
  // is personal state (allowed) NOT role-specific landing (deferred). Different
  // pages per role is still deferred until user evidence justifies it.
  // Viewers are hidden from this card — read-only, no assignments.
  const allCases = useStore((s) => s.cases);
  const personalWork = useMemo(() => {
    if (user.role === "viewer") return null;
    const mine = allCases.filter(
      (c) =>
        c.assignedTo === user.id &&
        (c.status === "open" || c.status === "in_progress")
    );
    // Peer review queue — provisional indicators not submitted by the current
    // user. Only relevant for sr analyst or higher (RBAC: indicator.promote).
    const canPromote =
      user.role === "senior_analyst" || user.role === "cti_lead" || user.role === "admin";
    const peerReview = canPromote
      ? indicators.filter(
          (i) => i.state === "provisional" && i.submittedBy !== user.id
        )
      : [];
    return {
      cases: mine,
      peerReview,
      total: mine.length + peerReview.length,
    };
  }, [allCases, indicators, user]);

  return (
    <div className="mx-auto max-w-7xl">
      {/* Headline + stat strip live in one block with a tighter internal gap.
          Larger between-section gaps (queue / right rail) are kept at space-y-12. */}
      <section className="space-y-8">
        <div>
          {/* Eyebrow now carries a ? affordance that opens the "Why this ranking?"
             tooltip. The principles explanation used to be a 200px right-rail
             card; it's static content and doesn't earn that real estate. */}
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] uppercase tracking-[0.18em] text-[#D6D8D8]/55">
              Home · ranked by relevance
            </span>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label="How is this ranked?"
                  className="inline-flex h-3.5 w-3.5 items-center justify-center text-[#D6D8D8]/35 hover:text-[#D6D8D8]/85 transition-colors"
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom" align="start" className="max-w-[320px]">
                <div className="text-[11px] leading-relaxed">
                  <div className="font-semibold text-[#D6D8D8] mb-1.5">
                    How this queue is ranked
                  </div>
                  <ul className="space-y-1 text-[#D6D8D8]/80">
                    <li>Internal observation — strongest single signal.</li>
                    <li>IR alignment — your active priority requirements.</li>
                    <li>Activity character — C2 &amp; exfil &gt; scanning.</li>
                    <li>Recency, threat profile fit, source agreement.</li>
                  </ul>
                  <p className="mt-2 text-[#D6D8D8]/55">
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
          <div className="mt-3 inline-flex items-center gap-2 text-[12px] text-[#D6D8D8]/65">
            <span className="text-[10px] uppercase tracking-[0.18em] text-[#D6D8D8]/40">
              Tuned for
            </span>
            <span className="text-[#D6D8D8]/85">
              {ANALYST_LEVER[user.id] ?? "—"}
            </span>
          </div>
          <p className="mt-4 max-w-2xl text-[14px] leading-relaxed text-[#D6D8D8]/65">
            Ranked by relevance to your environment, your active intelligence requirements, and the
            threats this analyst tracks. Activity volume is explicitly not a signal — internal
            observation is the strongest. We show you less, on purpose.
          </p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <Stat label="Critical" value={critical} icon={AlertTriangle} tone="critical" series={TREND_SERIES.critical} />
          <Stat label="High" value={high} icon={Activity} tone="high" series={TREND_SERIES.high} />
          <Stat label="Internally observed" value={internal} icon={Target} tone="internal" series={TREND_SERIES.internal} />
          <Stat label="Mass scanners" value={massScanners} icon={EyeOff} tone="scanner" series={TREND_SERIES.scanner} />
          <Stat label="Low-confidence" value={lowConfidence} icon={ShieldCheck} tone="muted" series={TREND_SERIES.muted} />
        </div>
      </section>

      {/* Full-width disposition chart — the platform's biggest differentiator
         gets the real estate. One chart, not a wall. The right-rail card that
         used to carry this data was removed when this landed. */}
      <section className="mt-12">
        <DispositionOutcomesChart bypassCauses={topBypassCauses} />
      </section>

      <section className="mt-12 grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-10">
        <div>
          {/* "Since you last looked" — first thing the returning analyst sees.
             Previously buried under the queue header subline; the returning
             analyst's first question is "what did I miss?", so it belongs above
             everything else. Only renders once localStorage has loaded. */}
          {lastLook && (
            <div className="mb-4 inline-flex items-center gap-2 rounded-md border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[12px]">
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
                <span className="text-[#D6D8D8]/65">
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
              <div className="text-[10px] uppercase tracking-[0.18em] text-[#D6D8D8]/55">
                Active queue
              </div>
              <h2 className="mt-1 text-[20px] font-medium tracking-tight text-[#D6D8D8]">
                {aboveFloor.length} {aboveFloor.length === 1 ? "indicator" : "indicators"} above your relevance floor
              </h2>
              {/* Operational subline — three numbers that answer "am I behind?" */}
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[#D6D8D8]/65">
                <DeltaBadge value={queueDelta} suffix="from yesterday" />
                <span className="text-[#D6D8D8]/25">·</span>
                <span>
                  avg dwell{" "}
                  <span className="font-mono tabular-nums text-[#D6D8D8]">
                    {formatHours(queueStats.avgDwellH)}
                  </span>
                </span>
                <span className="text-[#D6D8D8]/25">·</span>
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
              className="inline-flex items-center gap-2 rounded-full border border-[#D6D8D8]/30 bg-transparent px-4 py-1.5 text-[12px] font-medium text-[#D6D8D8] transition-colors hover:border-[#D6D8D8]/60"
            >
              <span className="inline-block h-2 w-2 rounded-full bg-gradient-to-br from-[#C66EE0] to-[#7DD3E0]" />
              Open Workbench
            </Link>
          </div>

          {/* Active threat groups in queue — at-a-glance read of who's hot
             without scanning row by row. §3.1 emphasizes threat groups as
             first-class; this is the at-a-glance projection of that. */}
          {activeGroups.length > 0 && (
            <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px]">
              <span className="uppercase tracking-[0.18em] text-[#D6D8D8]/55">
                Active in queue
              </span>
              {activeGroups.map((g, idx) => (
                <span key={g.id} className="inline-flex items-center gap-2">
                  {idx > 0 && <span className="text-[#D6D8D8]/25">·</span>}
                  <Link
                    href="/intelligence/threat-groups"
                    className="text-[#D6D8D8] hover:underline underline-offset-2"
                  >
                    {g.name}
                  </Link>
                  <span className="font-mono tabular-nums text-[#D6D8D8]/55">
                    ({g.count})
                  </span>
                </span>
              ))}
            </div>
          )}

          <div className="mt-6 space-y-2">
            {visible.map(({ i }) => (
              <TriageRow key={i.id} indicator={i} />
            ))}
            {aboveFloor.length === 0 && !showSuppressed && (
              <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.03] p-10 text-center">
                <div className="text-[13px] font-medium text-[#D6D8D8]">Nothing relevant today.</div>
                <p className="mx-auto mt-2 max-w-md text-[13px] text-[#D6D8D8]/55">
                  No indicators cleared the relevance floor for this analyst. Volume is shown but
                  never weighted — see Workbench for the full inventory.
                </p>
              </div>
            )}
          </div>

          {belowFloor.length > 0 && (
            <button
              onClick={() => setShowSuppressed((v) => !v)}
              className="mt-4 flex w-full items-center justify-between rounded-md border border-dashed border-white/15 bg-white/[0.02] px-4 py-3 text-[12px] text-[#D6D8D8]/65 transition-colors hover:border-white/20 hover:bg-white/[0.04]"
              aria-expanded={showSuppressed}
            >
              <span className="inline-flex items-center gap-2">
                <EyeIcon className="h-3.5 w-3.5 text-[#D6D8D8]/55" />
                <span>
                  <span className="font-mono tabular-nums text-[#D6D8D8]">{belowFloor.length}</span>{" "}
                  {belowFloor.length === 1 ? "indicator" : "indicators"} below the relevance floor
                  <span className="ml-1 text-[#D6D8D8]/40">(≤ {(RELEVANCE_FLOOR * 100).toFixed(0)})</span>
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
          {/* Your Work — personal state. Same card for every user; populated
             with that user's own work. NOT role-specific landing (we kept
             that deferred per decisions.md). Viewers don't see this card —
             they have no assignments. */}
          {personalWork && personalWork.total > 0 && (
            <YourWorkCard
              cases={personalWork.cases}
              peerReview={personalWork.peerReview}
            />
          )}

          {/* Team submission quality — role-gated (CTI lead / admin only).
             §5.6 / §6.6: per-analyst quality is a management surface, not a
             leaderboard. Visible only to roles that supervise. */}
          {showTeamQuality && teamAnalysts.length > 0 && (
            <TeamQualityCard analysts={teamAnalysts} />
          )}

          {/* Active IRs */}
          <div className="rounded-xl border border-white/10 bg-card p-5">
            <div className="text-[10px] uppercase tracking-[0.18em] text-[#D6D8D8]/55">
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
                      <span className={cn("text-[12px]", tier.titleClass)}>{ir.pir}</span>
                      <PriorityChip priority={ir.priority} />
                    </div>
                    <p className={cn("mt-1 text-[11px] leading-relaxed line-clamp-2", tier.bodyClass)}>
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
            className="flex items-center justify-between gap-2 rounded-md border border-white/10 bg-white/[0.02] px-3 py-2.5 text-[12px] transition-colors hover:border-white/20 hover:bg-white/[0.04]"
          >
            <span className="inline-flex items-center gap-2 text-[#D6D8D8]/65">
              <FileSearch className="h-3.5 w-3.5 text-[hsl(var(--brand-cyan))]" />
              <span>
                <span className="font-mono tabular-nums text-[#D6D8D8]">
                  {MOCK_SOURCE_CHANGES}
                </span>{" "}
                sources changed reliability this week
              </span>
            </span>
            <span className="text-[#D6D8D8]/40">→</span>
          </Link>

          {/* Model calibration — §4.4. The "platform learns" surface.
             A score of N should correspond to a real attack ~N% of the time
             across many indicators; the gap is the diagnostic. */}
          <CalibrationCard />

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

// §2.3 / §5.5 — bypass causes auto-categorized. Surface the top cause(s) so
// the team can target remediation (deployment_failure vs coverage_gap vs
// timing_gap vs control_failure vs policy_override).
function computeTopBypassCauses(
  dispositions: Disposition[]
): Array<{ cause: string; count: number }> {
  const counts: Record<string, number> = {};
  for (const d of dispositions) {
    if (d.outcome === "bypassed" && d.bypassCause) {
      counts[d.bypassCause] = (counts[d.bypassCause] ?? 0) + 1;
    }
  }
  return Object.entries(counts)
    .map(([cause, count]) => ({ cause, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 3);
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
      <span className="text-[#D6D8D8]/55">
        unchanged <span className="text-[#D6D8D8]/40">{suffix}</span>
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
      <span className="text-[#D6D8D8]/55"> {suffix}</span>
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
        bodyClass: "text-[#D6D8D8]/65",
      };
    case "p2":
      return {
        cardClass: "border-white/10 bg-transparent hover:bg-white/[0.02]",
        titleClass: "font-medium text-[#D6D8D8]/80",
        bodyClass: "text-[#D6D8D8]/55",
      };
  }
}

function PriorityChip({ priority }: { priority: "p0" | "p1" | "p2" }) {
  const cls =
    priority === "p0"
      ? "bg-[#D6D8D8] text-[#0F1523] border-transparent"
      : priority === "p1"
      ? "border-white/25 text-[#D6D8D8] bg-transparent"
      : "border-white/15 text-[#D6D8D8]/55 bg-transparent";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] uppercase tracking-widest font-medium",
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

type StatTone = "critical" | "high" | "internal" | "scanner" | "muted";

// Each tone defines: left-edge stripe color, icon color, numeral tint when
// the bucket has weight, and the sparkline color. Stripes only appear when
// value > 0 — a tile with 0 in it doesn't get loud just because it's "Critical".
const STAT_TONE: Record<
  StatTone,
  { stripe: string; icon: string; numeral: string; spark: string }
> = {
  critical: {
    stripe: "bg-[hsl(var(--sev-critical))]",
    icon: "text-[hsl(var(--sev-critical))]",
    numeral: "text-[hsl(var(--sev-critical))]",
    spark: "hsl(var(--sev-critical))",
  },
  high: {
    stripe: "bg-[hsl(var(--sev-high))]",
    icon: "text-[hsl(var(--sev-high))]",
    numeral: "text-[hsl(var(--sev-high))]",
    spark: "hsl(var(--sev-high))",
  },
  internal: {
    stripe: "bg-[hsl(var(--brand-cyan))]",
    icon: "text-[hsl(var(--brand-cyan))]",
    numeral: "text-[#D6D8D8]",
    spark: "hsl(var(--brand-cyan))",
  },
  scanner: {
    stripe: "bg-amber-400",
    icon: "text-amber-300",
    numeral: "text-[#D6D8D8]",
    spark: "rgb(252 211 77)",
  },
  muted: {
    stripe: "bg-white/10",
    icon: "text-[#D6D8D8]/40",
    numeral: "text-[#D6D8D8]/65",
    spark: "rgba(214, 216, 216, 0.4)",
  },
};

function Stat({
  label,
  value,
  icon: Icon,
  tone,
  series,
}: {
  label: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
  tone: StatTone;
  /** 7-day trajectory, oldest → newest */
  series: number[];
}) {
  const t = STAT_TONE[tone];
  const heavy = value > 0 && tone !== "muted";
  const trend = pickTrendFraming(series);
  // For most metrics, growth is the bad direction (more critical indicators,
  // more bypassed dispositions). For internal observation, growth is good —
  // the platform is detecting more threats inside the customer environment.
  const growthIsGood = tone === "internal";
  return (
    <div className="relative overflow-hidden rounded-xl border border-white/10 bg-card p-4">
      {heavy && (
        <span
          aria-hidden
          className={`absolute left-0 top-0 h-full w-[3px] ${t.stripe}`}
        />
      )}
      <div className="flex items-start justify-between">
        <div className="text-[10px] uppercase tracking-[0.18em] text-[#D6D8D8]/55">
          {label}
        </div>
        <Icon className={`h-4 w-4 ${t.icon}`} />
      </div>
      <div className="mt-3 flex items-end justify-between gap-3">
        <div
          className={cn(
            "font-mono text-[24px] leading-none font-semibold tabular-nums tracking-tight",
            heavy ? t.numeral : "text-[#D6D8D8]"
          )}
        >
          {value}
        </div>
        <Sparkline values={series} width={64} height={20} color={t.spark} fill={heavy} />
      </div>
      {/* Trend microline — only shown when there's something to say.
            A flat "flat · 7-day" line is low-value text the sparkline already
            implies; a "↘ -1 vs yesterday" is high-value interpretation that
            beats reading the sparkline slope. Conditional, not uniform. */}
      {trend.kind !== "flat" && (
        <div className="mt-2 text-[10px] text-[#D6D8D8]/55">
          <TrendMicroline framing={trend} growthIsGood={growthIsGood} />
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Trend framing

type TrendFraming =
  | { kind: "vs-yesterday"; delta: number }
  | { kind: "7-day"; delta: number }
  | { kind: "flat" };

function pickTrendFraming(series: number[]): TrendFraming {
  if (series.length < 2) return { kind: "flat" };
  const today = series[series.length - 1];
  const yesterday = series[series.length - 2];
  const weekStart = series[0];
  const dayDelta = today - yesterday;
  const weekDelta = today - weekStart;
  if (dayDelta !== 0) return { kind: "vs-yesterday", delta: dayDelta };
  if (weekDelta !== 0) return { kind: "7-day", delta: weekDelta };
  return { kind: "flat" };
}

// Default semantics: growth on a count-of-bad-things is the bad direction,
// shrinking is good. Caller flips this for metrics where growth is good
// (internal observations — more = more platform value).
function TrendMicroline({
  framing,
  growthIsGood,
}: {
  framing: TrendFraming;
  growthIsGood?: boolean;
}) {
  // Callers guard with `framing.kind !== "flat"` before rendering — the flat
  // case is low-signal noise the sparkline already implies. Defensive return
  // for callers that might forget.
  if (framing.kind === "flat") return null;
  const grew = framing.delta > 0;
  const isGood = growthIsGood ? grew : !grew;
  const color = isGood ? "text-emerald-300" : "text-amber-300";
  const Arrow = grew ? TrendingUp : (props: { className?: string }) => (
    <TrendingUp className={cn(props.className, "rotate-180")} />
  );
  return (
    <span className={cn("inline-flex items-center gap-1", color)}>
      <Arrow className="h-3 w-3" />
      <span className="font-mono tabular-nums">
        {grew ? "+" : ""}
        {framing.delta}
      </span>
      <span className="text-[#D6D8D8]/55">
        {framing.kind === "vs-yesterday" ? "vs yesterday" : "over 7 days"}
      </span>
    </span>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// IR coverage signal

function IRCoverageLine({ coverage }: { coverage?: { matches: number } }) {
  const matches = coverage?.matches ?? 0;
  // Coverage gap signal — when an IR has zero matches, the platform either
  // isn't catching it, the threat went dormant, or the IR is misconfigured.
  // All three are reasons a CTI lead should look.
  if (matches === 0) {
    return (
      <div className="mt-2 flex items-center gap-1.5 text-[10px]">
        <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-400" />
        <span className="text-amber-300/85">No matches this week — coverage gap?</span>
      </div>
    );
  }
  return (
    <div className="mt-2 flex items-center gap-1.5 text-[10px] text-[#D6D8D8]/55">
      <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" />
      <span>
        <span className="font-mono tabular-nums text-[#D6D8D8]/80">{matches}</span>{" "}
        match{matches === 1 ? "" : "es"} this week
      </span>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Team quality (CTI Lead only)

function TeamQualityCard({ analysts }: { analysts: User[] }) {
  const avg =
    analysts.reduce((s, u) => s + (u.qualityScore ?? 0), 0) / analysts.length;
  return (
    <div className="rounded-xl border border-white/10 bg-card p-5">
      <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.18em] text-[#D6D8D8]/55">
        <Users className="h-3 w-3" />
        Team submission quality
      </div>
      <div className="mt-1.5 flex items-baseline gap-2">
        <h3 className="text-[16px] font-medium tracking-tight text-[#D6D8D8]">
          {analysts.length} analyst{analysts.length === 1 ? "" : "s"}
        </h3>
        <span className="text-[12px] text-[#D6D8D8]/55">
          avg{" "}
          <span className="font-mono tabular-nums text-[#D6D8D8]">
            {Math.round(avg * 100)}%
          </span>
        </span>
      </div>
      <ul className="mt-4 space-y-2.5">
        {analysts
          .slice()
          .sort((a, b) => (b.qualityScore ?? 0) - (a.qualityScore ?? 0))
          .map((u) => {
            const score = Math.round((u.qualityScore ?? 0) * 100);
            const overrideRate = Math.round((u.overrideRate ?? 0) * 100);
            const series = ANALYST_QUALITY_SERIES[u.id];
            const climbingOverrides = overrideRate >= 15;
            return (
              <li key={u.id} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-[12px]">
                  <span className="truncate text-[#D6D8D8]">{u.fullName}</span>
                  <span className="font-mono tabular-nums text-[#D6D8D8]">
                    {score}%
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {series && (
                    <Sparkline
                      values={series}
                      width={80}
                      height={14}
                      color={
                        score >= 85
                          ? "hsl(var(--brand-cyan))"
                          : score >= 75
                          ? "rgba(214, 216, 216, 0.6)"
                          : "rgb(252 211 77)"
                      }
                    />
                  )}
                  <span className="text-[10px] text-[#D6D8D8]/55">
                    override{" "}
                    <span
                      className={cn(
                        "font-mono tabular-nums",
                        climbingOverrides ? "text-amber-300" : "text-[#D6D8D8]/80"
                      )}
                    >
                      {overrideRate}%
                    </span>
                  </span>
                </div>
              </li>
            );
          })}
      </ul>
      <p className="mt-4 text-[10px] text-[#D6D8D8]/55">
        Management surface — not gamified, not visible to the team.
      </p>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Model calibration

function CalibrationCard() {
  const pct = Math.round(MOCK_CALIBRATION.blockRate * 100);
  const targetPct = Math.round(MOCK_CALIBRATION.target * 100);
  const hitting = MOCK_CALIBRATION.blockRate >= MOCK_CALIBRATION.target;
  return (
    <div className="rounded-xl border border-white/10 bg-card p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 text-[10px] uppercase tracking-[0.18em] text-[#D6D8D8]/55">
          Calibration · 30d
          {/* Explanation moved into a hover — keeps the card tight */}
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label="What does calibration mean?"
                className="inline-flex h-3 w-3 items-center justify-center text-[#D6D8D8]/35 hover:text-[#D6D8D8]/85 transition-colors"
              >
                <Gauge className="h-3 w-3" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="left" className="max-w-[280px]">
              <div className="text-[11px] leading-relaxed text-[#D6D8D8]/85">
                Verdicts of {MOCK_CALIBRATION.bucket} should correspond to a real attack
                ~{targetPct}% of the time. Computed from closed-loop disposition over the last
                30 days. n={MOCK_CALIBRATION.sampleSize}.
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
        <span className="text-[11px] text-[#D6D8D8]/55">
          verdicts of {MOCK_CALIBRATION.bucket} blocked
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
      <div className="mt-1.5 text-[10px] text-[#D6D8D8]/55">
        target{" "}
        <span className="font-mono tabular-nums text-[#D6D8D8]/80">{targetPct}%</span> ·{" "}
        <span className="font-mono tabular-nums text-[#D6D8D8]/65">
          n={MOCK_CALIBRATION.sampleSize}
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
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 text-[11px] text-[#D6D8D8]/55">
        <div className="inline-flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="relative inline-flex h-1.5 w-1.5">
              <span className="absolute inset-0 rounded-full bg-emerald-400" />
              <span className="absolute inset-0 rounded-full bg-emerald-400 animate-ping opacity-40" />
            </span>
            <span>Live</span>
          </span>
          <span className="text-[#D6D8D8]/25">·</span>
          <span>
            Last refreshed{" "}
            <span className="font-mono tabular-nums text-[#D6D8D8]/80">
              {now ? formatClock(now) : "—"}
            </span>
          </span>
          <span className="text-[#D6D8D8]/25">·</span>
          <span>
            <span className="font-mono tabular-nums text-[#D6D8D8]/80">
              {connectorsHealthy}/{connectorsTotal}
            </span>{" "}
            connectors healthy
          </span>
          <span className="text-[#D6D8D8]/25">·</span>
          <span>
            stream lag{" "}
            <span className="font-mono tabular-nums text-[#D6D8D8]/80">
              {streamLagSeconds < 1 ? `<1s` : `${streamLagSeconds.toFixed(1)}s`}
            </span>
          </span>
        </div>
        <div className="text-[10px] text-[#D6D8D8]/40">
          Model v0.1.0 · Tenant Acme Financial — Production
        </div>
      </div>
    </footer>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Your Work — personal-state surface. Same card for every user; the data
// inside it reacts to who's logged in. Explicitly NOT role-specific landing
// (different pages per role) — see docs/decisions.md.

function YourWorkCard({
  cases,
  peerReview,
}: {
  cases: Case[];
  peerReview: Indicator[];
}) {
  const total = cases.length + peerReview.length;
  return (
    <div className="rounded-xl border border-white/10 bg-card p-5">
      <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.18em] text-[#D6D8D8]/55">
        <Inbox className="h-3 w-3" />
        Your work
      </div>
      <h3 className="mt-1.5 text-[16px] font-medium tracking-tight text-[#D6D8D8]">
        <span className="font-mono tabular-nums">{total}</span> item
        {total === 1 ? "" : "s"} need attention
      </h3>

      {cases.length > 0 && (
        <div className="mt-4">
          <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.18em] text-[#D6D8D8]/55">
            <span className="inline-flex items-center gap-1.5">
              <Briefcase className="h-3 w-3" />
              Assigned cases
            </span>
            <span className="font-mono tabular-nums text-[#D6D8D8]/65">
              {cases.length}
            </span>
          </div>
          <ul className="mt-2 space-y-1">
            {cases.slice(0, 3).map((c) => (
              <li key={c.id}>
                <Link
                  href={`/workbench/cases?selected=${c.id}`}
                  className="block rounded-md border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5 transition-colors hover:border-white/15 hover:bg-white/[0.04]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[12px] text-[#D6D8D8]">{c.title}</span>
                    <span className="font-mono text-[9px] uppercase tracking-widest text-[#D6D8D8]/55">
                      {c.status.replace(/_/g, " ")}
                    </span>
                  </div>
                </Link>
              </li>
            ))}
            {cases.length > 3 && (
              <li>
                <Link
                  href="/workbench/cases"
                  className="block px-2.5 py-1 text-[11px] text-[#D6D8D8]/55 hover:text-[#D6D8D8]"
                >
                  +{cases.length - 3} more →
                </Link>
              </li>
            )}
          </ul>
        </div>
      )}

      {peerReview.length > 0 && (
        <div className="mt-4 border-t border-white/[0.06] pt-4">
          <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.18em] text-[#D6D8D8]/55">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3 w-3" />
              Peer review queue
            </span>
            <span className="font-mono tabular-nums text-[#D6D8D8]/65">
              {peerReview.length}
            </span>
          </div>
          <ul className="mt-2 space-y-1">
            {peerReview.slice(0, 2).map((i) => (
              <li key={i.id}>
                <Link
                  href={`/workbench/indicators?selected=${i.id}`}
                  className="block rounded-md border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5 transition-colors hover:border-white/15 hover:bg-white/[0.04]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-mono text-[11px] text-[#D6D8D8]">
                      {i.value}
                    </span>
                    <span className="text-[9px] uppercase tracking-widest text-amber-300/85">
                      provisional
                    </span>
                  </div>
                </Link>
              </li>
            ))}
            {peerReview.length > 2 && (
              <li>
                <Link
                  href="/workbench/indicators?state=provisional"
                  className="block px-2.5 py-1 text-[11px] text-[#D6D8D8]/55 hover:text-[#D6D8D8]"
                >
                  +{peerReview.length - 2} more →
                </Link>
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Disposition outcomes chart — the platform's defensible differentiator
// (§2.3 / §5.5) made the page's substantial centerpiece. One chart, not a wall.
//
// Shows 30 daily buckets stacked by outcome: Blocked (emerald), Bypassed
// (amber), False positive (muted), No encounter (very faint). The shape over
// time is the story. The "top bypass causes" footer keeps the differentiating
// taxonomy visible without taking its own card.

interface DayOutcome {
  blocked: number;
  bypassed: number;
  falsePositive: number;
  noEncounter: number;
}

// Deterministic 30-day series. The platform would compute this from the live
// disposition log; here it's a seeded shape with realistic daily variance.
const DISPOSITION_30_DAY: DayOutcome[] = Array.from({ length: 30 }, (_, i) => {
  // Sine-based variance — gives realistic-looking peaks and troughs.
  const wave = (offset: number) => Math.abs(Math.sin(i * 0.7 + offset));
  return {
    blocked: Math.round(wave(1) * 5 + 5), // 5–10
    // Bypasses cluster — a couple of bad days in the middle of the month
    bypassed: [4, 5, 14, 22].includes(i) ? Math.round(wave(2) * 2 + 1) : 0,
    falsePositive: i % 5 === 0 ? Math.round(wave(3) * 2) : 0,
    noEncounter: Math.round(wave(4) * 2),
  };
});

function DispositionOutcomesChart({
  bypassCauses,
}: {
  bypassCauses: Array<{ cause: string; count: number }>;
}) {
  const data = DISPOSITION_30_DAY;

  // Totals across the 30 days
  const totals = data.reduce(
    (acc, d) => ({
      blocked: acc.blocked + d.blocked,
      bypassed: acc.bypassed + d.bypassed,
      falsePositive: acc.falsePositive + d.falsePositive,
      noEncounter: acc.noEncounter + d.noEncounter,
    }),
    { blocked: 0, bypassed: 0, falsePositive: 0, noEncounter: 0 }
  );
  const total =
    totals.blocked + totals.bypassed + totals.falsePositive + totals.noEncounter;
  const blockRate =
    totals.blocked + totals.bypassed > 0
      ? (totals.blocked / (totals.blocked + totals.bypassed)) * 100
      : 100;

  // Chart geometry. SVG scales to container via preserveAspectRatio="none" on
  // a fixed viewBox, so the bars stretch full-width.
  const chartH = 140;
  const chartW = 1200;
  const dayWidth = chartW / data.length;
  const barWidth = dayWidth * 0.7;
  const barGap = (dayWidth - barWidth) / 2;
  const maxStack = Math.max(
    ...data.map((d) => d.blocked + d.bypassed + d.falsePositive + d.noEncounter)
  );
  const scaleY = (chartH - 4) / maxStack;

  return (
    <div className="rounded-xl border border-white/10 bg-card p-6 md:p-8">
      {/* Header — eyebrow, headline, summary metrics */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[10px] uppercase tracking-[0.18em] text-[#D6D8D8]/55">
            Disposition outcomes · 30 days
          </div>
          <h2 className="mt-1.5 text-[22px] font-medium tracking-tight text-[#D6D8D8]">
            Closed the loop on{" "}
            <span className="font-mono tabular-nums">{total}</span> indicators
          </h2>
        </div>
        <div className="flex items-end gap-6">
          <SummaryMetric label="Block rate" value={`${blockRate.toFixed(0)}%`} tone="emerald" />
          <SummaryMetric label="Bypassed" value={totals.bypassed} tone="amber" />
          <SummaryMetric label="False pos" value={totals.falsePositive} tone="muted" />
        </div>
      </div>

      {/* Stacked bar chart */}
      <div className="mt-6">
        <svg
          viewBox={`0 0 ${chartW} ${chartH}`}
          preserveAspectRatio="none"
          className="block w-full"
          style={{ height: chartH }}
          role="img"
          aria-label="Disposition outcomes per day over the last 30 days"
        >
          {data.map((d, i) => {
            const x = i * dayWidth + barGap;
            const blockedH = d.blocked * scaleY;
            const bypassedH = d.bypassed * scaleY;
            const fpH = d.falsePositive * scaleY;
            const neH = d.noEncounter * scaleY;
            let y = chartH;
            // Bottom-up stack order: blocked (the headline outcome) anchored at
            // the bottom; bypassed above so the amber pops where it matters;
            // false-positive and no-encounter sit at the top as quieter layers.
            return (
              <g key={i}>
                <rect
                  x={x}
                  y={(y -= blockedH)}
                  width={barWidth}
                  height={blockedH}
                  rx={1}
                  fill="rgb(52 211 153)"
                  opacity={0.85}
                />
                <rect
                  x={x}
                  y={(y -= bypassedH)}
                  width={barWidth}
                  height={bypassedH}
                  rx={1}
                  fill="rgb(252 211 77)"
                  opacity={0.9}
                />
                <rect
                  x={x}
                  y={(y -= fpH)}
                  width={barWidth}
                  height={fpH}
                  rx={1}
                  fill="rgba(214, 216, 216, 0.45)"
                />
                <rect
                  x={x}
                  y={(y -= neH)}
                  width={barWidth}
                  height={neH}
                  rx={1}
                  fill="rgba(214, 216, 216, 0.15)"
                />
              </g>
            );
          })}
        </svg>
        {/* Date axis — coarse weekly markers, not a tick per day */}
        <div className="mt-2 flex justify-between font-mono text-[10px] tabular-nums text-[#D6D8D8]/40">
          <span>30d ago</span>
          <span>3w</span>
          <span>2w</span>
          <span>1w</span>
          <span>today</span>
        </div>
      </div>

      {/* Legend + bypass causes footer in one row — keeps the differentiating
         taxonomy attached to the chart that made it visible. */}
      <div className="mt-5 flex flex-wrap items-start justify-between gap-x-8 gap-y-3 border-t border-white/[0.06] pt-4">
        <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#D6D8D8]/65">
          <LegendSwatch color="rgb(52 211 153)" label="Blocked" />
          <LegendSwatch color="rgb(252 211 77)" label="Bypassed" />
          <LegendSwatch color="rgba(214, 216, 216, 0.55)" label="False positive" />
          <LegendSwatch color="rgba(214, 216, 216, 0.25)" label="No encounter" />
        </div>
        {bypassCauses.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="text-[10px] uppercase tracking-[0.18em] text-amber-300/85">
              Top bypass causes
            </span>
            {bypassCauses.map((c) => (
              <span
                key={c.cause}
                className="inline-flex items-center gap-1.5 rounded border border-amber-400/20 bg-amber-400/[0.04] px-1.5 py-0.5"
              >
                <span className="capitalize text-[#D6D8D8]/85">
                  {c.cause.replace(/_/g, " ")}
                </span>
                <span className="font-mono tabular-nums text-[#D6D8D8]/55">
                  ×{c.count}
                </span>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function SummaryMetric({
  label,
  value,
  tone,
}: {
  label: string;
  value: number | string;
  tone: "emerald" | "amber" | "muted";
}) {
  const cls =
    tone === "emerald"
      ? "text-emerald-300"
      : tone === "amber"
      ? "text-amber-300"
      : "text-[#D6D8D8]/65";
  return (
    <div className="text-right">
      <div className="text-[10px] uppercase tracking-[0.18em] text-[#D6D8D8]/55">
        {label}
      </div>
      <div
        className={cn(
          "mt-1 font-mono text-[22px] leading-none font-semibold tabular-nums",
          cls
        )}
      >
        {value}
      </div>
    </div>
  );
}

function LegendSwatch({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        aria-hidden
        className="inline-block h-2 w-2 rounded-[2px]"
        style={{ backgroundColor: color }}
      />
      <span>{label}</span>
    </span>
  );
}
