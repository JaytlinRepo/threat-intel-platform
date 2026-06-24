"use client";

// Stat tile — the standard metric card across all three dashboard views.
// Left-edge stripe + numeric value + sparkline + optional trend microline.
// Extracted from app/(app)/home/page.tsx so the weekly and executive views
// share the same primitive.

import { TrendingUp } from "lucide-react";
import { Sparkline } from "@/components/design-system";
import { dashboardCardClass } from "@/components/dashboard/dashboard-card";
import { DASHBOARD_EYEBROW } from "@/components/dashboard/dashboard-typography";
import { cn } from "@/lib/utils";

export type StatTone = "critical" | "high" | "internal" | "scanner" | "muted";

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
    icon: "text-[#D6D8D8]/75",
    numeral: "text-[#D6D8D8]/82",
    spark: "rgba(214, 216, 216, 0.4)",
  },
};

type TrendFraming =
  | { kind: "vs-yesterday"; delta: number }
  | { kind: "7-day"; delta: number }
  | { kind: "flat" };

export function pickTrendFraming(series: number[]): TrendFraming {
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

function TrendMicroline({
  framing,
  growthIsGood,
}: {
  framing: TrendFraming;
  growthIsGood?: boolean;
}) {
  if (framing.kind === "flat") return null;
  const grew = framing.delta > 0;
  const isGood = growthIsGood ? grew : !grew;
  const color = isGood ? "text-emerald-300" : "text-amber-300";
  const Arrow = grew
    ? TrendingUp
    : (props: { className?: string }) => (
        <TrendingUp className={cn(props.className, "rotate-180")} />
      );
  return (
    <span className={cn("inline-flex items-center gap-1", color)}>
      <Arrow className="h-3 w-3" />
      <span className="font-mono tabular-nums">
        {grew ? "+" : ""}
        {framing.delta}
      </span>
      <span className="text-[#D6D8D8]/70">
        {framing.kind === "vs-yesterday" ? "vs yesterday" : "over 7 days"}
      </span>
    </span>
  );
}

export interface StatTileProps {
  label: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
  tone: StatTone;
  /** Trajectory, oldest → newest. Length determines the sparkline range. */
  series: number[];
  /** Default: growth on a count-of-bad-things is bad. Flip for "more internal hits = good." */
  growthIsGood?: boolean;
}

export function StatTile({ label, value, icon: Icon, tone, series, growthIsGood }: StatTileProps) {
  const t = STAT_TONE[tone];
  const heavy = value > 0 && tone !== "muted";
  const trend = pickTrendFraming(series);
  const isInternal = tone === "internal";
  const effectiveGrowthIsGood = growthIsGood ?? isInternal;
  return (
    <div className={dashboardCardClass("md", "relative")}>
      {heavy && (
        <span aria-hidden className={`absolute left-0 top-0 h-full w-[3px] ${t.stripe}`} />
      )}
      <div className="flex items-start justify-between">
        <div className={DASHBOARD_EYEBROW}>{label}</div>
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
      {trend.kind !== "flat" && (
        <div className="mt-2 text-[12px] text-[#D6D8D8]/70">
          <TrendMicroline framing={trend} growthIsGood={effectiveGrowthIsGood} />
        </div>
      )}
    </div>
  );
}
