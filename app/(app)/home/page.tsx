// Home — the morning surface. Status and orientation.
// Focal point: the triage queue. Right rail: active IRs + ranking rationale.
// Everything is glanceable and clickable; clicks land in Workbench or Intelligence.

"use client";
import { useMemo, useState } from "react";
import { useStore, useSourcesMap } from "@/lib/store";
import { TriageRow, computeIRMatches } from "@/components/triage/triage-row";
import { computeVerdict, bucketFromScore } from "@/lib/scoring";
import { computeRelevance } from "@/lib/relevance";
import { Sparkline } from "@/components/design-system";
import { cn } from "@/lib/utils";
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  EyeIcon,
  EyeOff,
  FileSearch,
  ShieldCheck,
  Target,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";

const RELEVANCE_FLOOR = 0.35;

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

  // Disposition throughput — counted from the seeded data.
  // (Seed dispositions are all recent enough to count as "this week".)
  const dispositionStats = useMemo(() => {
    const total = dispositions.length;
    const blocked = dispositions.filter((d) => d.outcome === "blocked").length;
    const bypassed = dispositions.filter((d) => d.outcome === "bypassed").length;
    const fp = dispositions.filter((d) => d.outcome === "false_positive").length + MOCK_FALSE_POSITIVES;
    return { total: total + MOCK_FALSE_POSITIVES, blocked, bypassed, falsePositive: fp };
  }, [dispositions]);

  // Disposition trend (mock 7-day blocks/day series for the sparkline).
  const dispositionSeries = [1, 2, 1, 3, 2, 2, 1];

  return (
    <div className="mx-auto max-w-7xl">
      {/* Headline + stat strip live in one block with a tighter internal gap.
          Larger between-section gaps (queue / right rail) are kept at space-y-12. */}
      <section className="space-y-8">
        <div>
          <div className="text-[10px] uppercase tracking-[0.18em] text-[#D6D8D8]/55">
            Home · ranked by relevance
          </div>
          <h1 className="mt-3 text-[32px] leading-[1.1] font-medium tracking-[-0.02em] text-[#D6D8D8]">
            Today&apos;s signal.
          </h1>
          <p className="mt-3 max-w-2xl text-[14px] leading-relaxed text-[#D6D8D8]/65">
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

      <section className="mt-12 grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-10">
        <div>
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
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Disposition throughput — closed-loop visible from Home */}
          <div className="rounded-xl border border-white/10 bg-card p-5">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[10px] uppercase tracking-[0.18em] text-[#D6D8D8]/55">
                  Disposition · this week
                </div>
                <h3 className="mt-1 text-[16px] font-medium tracking-tight text-[#D6D8D8]">
                  Closed the loop on{" "}
                  <span className="font-mono tabular-nums">{dispositionStats.total}</span>
                </h3>
              </div>
              <Sparkline
                values={dispositionSeries}
                width={60}
                height={20}
                color="hsl(var(--brand-cyan))"
                fill
              />
            </div>
            <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
              <ThroughputCell
                label="Blocked"
                value={dispositionStats.blocked}
                tone="emerald-300"
              />
              <ThroughputCell
                label="Bypassed"
                value={dispositionStats.bypassed}
                tone="amber-300"
              />
              <ThroughputCell
                label="False pos"
                value={dispositionStats.falsePositive}
                tone="muted"
              />
            </dl>
            <Link
              href="/workbench/cases"
              className="mt-4 inline-flex items-center gap-1 text-[12px] font-medium text-[#D6D8D8]/65 hover:text-[#D6D8D8]"
            >
              See bypass causes →
            </Link>
          </div>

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

          {/* Why this ranking — kept short, kept last */}
          <div className="rounded-xl border border-white/10 bg-card p-5">
            <div className="text-[10px] uppercase tracking-[0.18em] text-[#D6D8D8]/55">
              Why this ranking?
            </div>
            <h3 className="mt-1 text-[16px] font-medium tracking-tight text-[#D6D8D8]">
              Relevance, not volume.
            </h3>
            <ul className="mt-3 space-y-1.5 text-[12px] leading-relaxed text-[#D6D8D8]/80">
              <li>Internal observation — strongest single signal.</li>
              <li>IR alignment — your active priority requirements.</li>
              <li>Activity character — C2 &amp; exfil &gt; scanning.</li>
              <li>Recency, threat profile fit, source agreement.</li>
            </ul>
            <p className="mt-3 text-[11px] text-[#D6D8D8]/55">
              Volume is shown but never weighted. Confirmed mass scanners are visually labeled and
              suppressed unless internally observed.
            </p>
          </div>
        </aside>
      </section>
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

function ThroughputCell({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "emerald-300" | "amber-300" | "muted";
}) {
  const numClass =
    tone === "emerald-300"
      ? "text-emerald-300"
      : tone === "amber-300"
      ? "text-amber-300"
      : "text-[#D6D8D8]/65";
  return (
    <div>
      <div className="text-[10px] uppercase tracking-[0.14em] text-[#D6D8D8]/55">{label}</div>
      <div
        className={cn(
          "mt-1 font-mono text-[20px] leading-none font-semibold tabular-nums",
          numClass
        )}
      >
        {value}
      </div>
    </div>
  );
}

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
      {/* Trend microline — chooses its own framing per metric:
            - if yesterday's value changed, report vs yesterday (most actionable)
            - if yesterday is flat but the week moved, report the 7-day delta
            - if truly flat across the week, say so explicitly                  */}
      <div className="mt-2 text-[10px] text-[#D6D8D8]/55">
        <TrendMicroline framing={trend} growthIsGood={growthIsGood} />
      </div>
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
  if (framing.kind === "flat") {
    return <span>flat · 7 days</span>;
  }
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
