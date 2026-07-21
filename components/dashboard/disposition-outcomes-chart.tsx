"use client";

// DispositionOutcomesChart — stacked daily bars showing the §2.3/§5.5 closed-
// loop story: blocked / bypassed / false-positive / no-encounter per day. The
// shape over time is the headline. Top bypass causes appear in the footer to
// keep the differentiating taxonomy attached to the chart that made it visible.
//
// Originally lived inside home/page.tsx. Lifted here so the analyst, weekly,
// and executive dashboard views all draw from one implementation.
//
// The data series is generated deterministically when `data` isn't passed,
// preserving the original home-page behavior. Pass `data` to drive it from
// real dispositions; pass `windowDays` to widen or narrow the time axis.

import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { dispositionInsightPayload } from "@/lib/dashboard-chart-insight-facts";
import { CHART_BAR_REST, CHART_CURTAIN, CHART_DISPOSITION, CHART_ACCENT, chartInk } from "./chart-theme";
import { DashboardCard } from "./dashboard-card";
import {
  ChartTooltip,
  ChartTooltipRow,
} from "./chart-interactive";
import { ChartInsightStrip } from "./chart-insight-strip";

export interface DayOutcome {
  blocked: number;
  bypassed: number;
  falsePositive: number;
  noEncounter: number;
}

export interface DispositionOutcomesChartProps {
  /** Days of data to render. Default 30. */
  windowDays?: 7 | 30 | 60 | 90;
  /** Daily buckets. Length must match `windowDays`. If omitted, a deterministic
   *  seeded series matching the requested window is generated. */
  data?: DayOutcome[];
  /** Top bypass causes shown in the footer. Empty array hides the footer chip row. */
  bypassCauses?: Array<{ cause: string; count: number }>;
}

export function DispositionOutcomesChart({
  windowDays = 30,
  data,
  bypassCauses = [],
}: DispositionOutcomesChartProps) {
  const series = data ?? defaultSeries(windowDays);

  const totals = series.reduce(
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

  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 });

  const chartH = 140;
  const chartW = 1200;
  const dayWidth = chartW / series.length;
  const barWidth = dayWidth * 0.7;
  const barGap = (dayWidth - barWidth) / 2;
  const maxStack = Math.max(
    1,
    ...series.map((d) => d.blocked + d.bypassed + d.falsePositive + d.noEncounter)
  );
  const scaleY = (chartH - 4) / maxStack;

  const axisLabels = axisLabelsFor(windowDays);

  const insight = useMemo(
    () => dispositionInsightPayload(series, windowDays),
    [series, windowDays]
  );

  const onDayHover = (index: number | null, e?: React.MouseEvent) => {
    setHoverIndex(index);
    if (index !== null && e) {
      const container = e.currentTarget.closest(".relative");
      if (container instanceof HTMLElement) {
        const r = container.getBoundingClientRect();
        setTooltipPos({ x: e.clientX - r.left, y: e.clientY - r.top });
      }
    }
  };

  return (
    <DashboardCard padding="lg">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">
            Disposition outcomes · {windowDays} days
          </div>
          <h2 className="mt-1.5 text-[22px] font-medium tracking-tight text-foreground">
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

      <div className="mt-6 relative">
        <svg
          viewBox={`0 0 ${chartW} ${chartH}`}
          preserveAspectRatio="none"
          className="block w-full cursor-crosshair"
          style={{ height: chartH }}
          role="img"
          aria-label={`Disposition outcomes per day over the last ${windowDays} days`}
        >
          {series.map((d, i) => {
            const x = i * dayWidth + barGap;
            const total = d.blocked + d.bypassed + d.falsePositive + d.noEncounter;
            const totalH = total * scaleY;
            const blockedH = d.blocked * scaleY;
            const bypassedH = d.bypassed * scaleY;
            const fpH = d.falsePositive * scaleY;
            const neH = d.noEncounter * scaleY;
            const active = hoverIndex === i;
            const dim = hoverIndex !== null && !active;
            let y = chartH;

            return (
              <g key={i}>
                <rect
                  x={x - barGap}
                  y={0}
                  width={dayWidth}
                  height={chartH}
                  fill="transparent"
                  onMouseEnter={(e) => onDayHover(i, e)}
                  onMouseMove={(e) => onDayHover(i, e)}
                  onMouseLeave={() => onDayHover(null)}
                />
                {active && (
                  <rect
                    x={x - barGap * 0.5}
                    y={0}
                    width={dayWidth + barGap}
                    height={chartH}
                    fill={CHART_CURTAIN}
                    rx={4}
                    pointerEvents="none"
                  />
                )}
                {!active && (
                  <rect
                    x={x}
                    y={chartH - totalH}
                    width={barWidth}
                    height={Math.max(totalH, total > 0 ? 2 : 0)}
                    rx={2}
                    fill={CHART_BAR_REST}
                    opacity={dim ? 0.4 : 0.85}
                    pointerEvents="none"
                  />
                )}
                {active && (
                  <>
                    <rect
                      x={x}
                      y={(y -= blockedH)}
                      width={barWidth}
                      height={blockedH}
                      rx={1}
                      fill={CHART_DISPOSITION.blocked}
                    />
                    <rect
                      x={x}
                      y={(y -= bypassedH)}
                      width={barWidth}
                      height={bypassedH}
                      rx={1}
                      fill={CHART_DISPOSITION.bypassed}
                    />
                    <rect
                      x={x}
                      y={(y -= fpH)}
                      width={barWidth}
                      height={fpH}
                      rx={1}
                      fill={CHART_DISPOSITION.falsePositive}
                    />
                    <rect
                      x={x}
                      y={(y -= neH)}
                      width={barWidth}
                      height={neH}
                      rx={1}
                      fill={CHART_DISPOSITION.noEncounter}
                    />
                    <circle
                      cx={x + barWidth / 2}
                      cy={chartH - totalH - 6}
                      r={4}
                      fill="#fff"
                      stroke={CHART_ACCENT}
                      strokeWidth={1.5}
                      pointerEvents="none"
                    />
                  </>
                )}
              </g>
            );
          })}
        </svg>
        <ChartTooltip x={tooltipPos.x} y={tooltipPos.y} visible={hoverIndex !== null}>
          {hoverIndex !== null && series[hoverIndex] && (
            <>
              <div className="mb-1.5 text-[12px] uppercase tracking-[0.12em] text-foreground/72">
                Day {hoverIndex + 1}
              </div>
              <ChartTooltipRow label="Blocked" value={series[hoverIndex].blocked} color={CHART_DISPOSITION.blocked} />
              <ChartTooltipRow label="Bypassed" value={series[hoverIndex].bypassed} color={CHART_DISPOSITION.bypassed} />
              <ChartTooltipRow label="False positive" value={series[hoverIndex].falsePositive} color={CHART_DISPOSITION.falsePositive} />
              <ChartTooltipRow label="No encounter" value={series[hoverIndex].noEncounter} color={CHART_DISPOSITION.noEncounter} />
            </>
          )}
        </ChartTooltip>
        <div className="mt-2 flex justify-between font-mono text-[11px] uppercase tracking-widest tabular-nums text-foreground/68">
          {axisLabels.map((label, i) => (
            <span
              key={label}
              className={cn(
                hoverIndex !== null &&
                  i === Math.round((hoverIndex / (series.length - 1)) * (axisLabels.length - 1)) &&
                  "font-semibold text-[hsl(188,60%,68%)]"
              )}
            >
              {label}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-start justify-between gap-x-8 gap-y-3 border-t border-foreground/10 pt-4">
        <div className="flex flex-wrap items-center gap-4 text-[13px] text-foreground/70">
          <LegendSwatch color={CHART_DISPOSITION.blocked} label="Blocked" />
          <LegendSwatch color={CHART_DISPOSITION.bypassed} label="Bypassed" />
          <LegendSwatch color={CHART_DISPOSITION.falsePositive} label="False positive" />
          <LegendSwatch color={CHART_DISPOSITION.noEncounter} label="No encounter" />
        </div>
        {bypassCauses.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-[13px]">
            <span className="text-[12px] uppercase tracking-[0.18em] text-amber-300/85">
              Top bypass causes
            </span>
            {bypassCauses.map((c) => (
              <span
                key={c.cause}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded border px-1.5 py-0.5",
                  c.cause === "uncategorized"
                    ? "border-foreground/20 bg-foreground/[0.03]"
                    : "border-amber-400/20 bg-amber-400/[0.04]"
                )}
              >
                <span
                  className={cn(
                    "capitalize",
                    c.cause === "uncategorized"
                      ? "text-foreground/70"
                      : "text-foreground/85"
                  )}
                >
                  {c.cause.replace(/_/g, " ")}
                </span>
                <span className="font-mono tabular-nums text-foreground/70">×{c.count}</span>
              </span>
            ))}
          </div>
        )}
      </div>

      <ChartInsightStrip payload={insight} />
    </DashboardCard>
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
      ? "text-amber-800 dark:text-amber-300"
      : "text-foreground/70";
  return (
    <div className="text-right">
      <div className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">{label}</div>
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

function defaultSeries(windowDays: number): DayOutcome[] {
  return Array.from({ length: windowDays }, (_, i) => {
    const wave = (offset: number) => Math.abs(Math.sin(i * 0.7 + offset));
    return {
      blocked: Math.round(wave(1) * 5 + 5),
      bypassed: [4, 5, 14, 22].includes(i) ? Math.round(wave(2) * 2 + 1) : 0,
      falsePositive: i % 5 === 0 ? Math.round(wave(3) * 2) : 0,
      noEncounter: Math.round(wave(4) * 2),
    };
  });
}

function axisLabelsFor(windowDays: number): string[] {
  if (windowDays <= 7) return ["7d ago", "5d", "3d", "1d", "today"];
  if (windowDays >= 90) return ["90d ago", "60d", "30d", "1w", "today"];
  if (windowDays >= 60) return ["60d ago", "45d", "30d", "2w", "today"];
  return ["30d ago", "3w", "2w", "1w", "today"];
}
