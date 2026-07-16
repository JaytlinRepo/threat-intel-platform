"use client";

import { useMemo, useState } from "react";
import type { DailyActivityStacks } from "@/lib/dashboard-charts";
import { stackedActivityInsightPayload } from "@/lib/dashboard-chart-insight-facts";
import { CHART_BAR_REST } from "./chart-theme";
import {
  ChartCard,
  ChartDefs,
  ChartHighlightCurtain,
  ChartTooltip,
  ChartTooltipRow,
  ChartXLabels,
  ChartYGrid,
  DEFAULT_CHART_LAYOUT,
  chartBarSlot,
  chartInner,
  nearestAxisLabelIndex,
  useChartUid,
  type ChartLayout,
} from "./chart-interactive";
import { axisLabelsForWindow } from "./chart-utils";

export interface StackedDailyChartProps {
  data: DailyActivityStacks;
  label?: string;
  height?: number;
}

function dayLabel(index: number, count: number): string {
  const daysAgo = count - 1 - index;
  if (daysAgo === 0) return "Today";
  if (daysAgo === 1) return "Yesterday";
  return `${daysAgo}d ago`;
}

export function StackedDailyChart({
  data,
  label = "Activity class mix per day",
  height = 220,
}: StackedDailyChartProps) {
  const uid = useChartUid();
  const { windowDays, segments } = data;
  const layout: ChartLayout = { ...DEFAULT_CHART_LAYOUT, height };
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 });

  const dailyTotals = Array.from({ length: windowDays }, (_, day) =>
    segments.reduce((s, seg) => s + (seg.values[day] ?? 0), 0)
  );
  const minY = 0;
  const maxY = Math.max(...dailyTotals, 1);
  const { innerH } = chartInner(layout);
  const axisLabels = axisLabelsForWindow(windowDays);
  const activeAxis =
    hoverIndex !== null
      ? nearestAxisLabelIndex(hoverIndex, windowDays, axisLabels.length)
      : null;

  const onDayHover = (day: number | null, e?: React.MouseEvent) => {
    setHoverIndex(day);
    if (day !== null && e) {
      const container = e.currentTarget.closest(".relative");
      if (container instanceof HTMLElement) {
        const r = container.getBoundingClientRect();
        setTooltipPos({ x: e.clientX - r.left, y: e.clientY - r.top });
      }
    }
  };

  const insight = useMemo(
    () => (segments.length > 0 ? stackedActivityInsightPayload(data, label) : undefined),
    [data, label, segments.length]
  );

  return (
    <ChartCard
      label={label}
      insight={insight}
      footer={
        segments.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-3 border-t border-foreground/10 pt-3 text-[13px] text-foreground/78">
            <span className="text-foreground/75">Hover a day to see class breakdown</span>
          </div>
        ) : undefined
      }
    >
      {segments.length === 0 ? (
        <p className="text-[14px] text-foreground/78">No activity breakdown in this window.</p>
      ) : (
        <div className="relative">
          <svg
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            className="block w-full"
            style={{ height: layout.height }}
            role="img"
            aria-label={label}
          >
            <ChartDefs uid={uid} segmentCount={segments.length} />
            <ChartYGrid layout={layout} minY={minY} maxY={maxY} />
            {hoverIndex !== null && (
              <ChartHighlightCurtain
                layout={layout}
                index={hoverIndex}
                count={windowDays}
                mode="bar"
              />
            )}
            {Array.from({ length: windowDays }, (_, day) => {
              const { x, w } = chartBarSlot(day, windowDays, layout);
              const total = dailyTotals[day] ?? 0;
              const totalH = (total / maxY) * innerH;
              const active = hoverIndex === day;
              const dimmed = hoverIndex !== null && !active;
              const baseY = layout.padTop + innerH - totalH;

              return (
                <g key={day}>
                  <rect
                    x={x - w * 0.15}
                    y={layout.padTop}
                    width={w * 1.3}
                    height={innerH}
                    fill="transparent"
                    onMouseEnter={(e) => onDayHover(day, e)}
                    onMouseMove={(e) => onDayHover(day, e)}
                    onMouseLeave={() => onDayHover(null)}
                    className="cursor-crosshair"
                  />
                  {!active && (
                    <rect
                      x={x}
                      y={baseY}
                      width={w}
                      height={Math.max(totalH, total > 0 ? 2 : 0)}
                      rx={3}
                      fill={CHART_BAR_REST}
                      opacity={dimmed ? 0.45 : 0.9}
                      pointerEvents="none"
                    />
                  )}
                  {active &&
                    (() => {
                      let y = layout.padTop + innerH;
                      const activeSegs = segments.filter((seg) => (seg.values[day] ?? 0) > 0);
                      const thinW = w / Math.max(activeSegs.length, 1);
                      return activeSegs.map((seg, segIdx) => {
                        const v = seg.values[day] ?? 0;
                        const h = (v / maxY) * innerH;
                        y -= h;
                        const segX = x + segIdx * thinW + thinW * 0.08;
                        const barW = thinW * 0.84;
                        return (
                          <rect
                            key={seg.id}
                            x={segX}
                            y={y}
                            width={barW}
                            height={h}
                            rx={2}
                            fill={`url(#${uid}-seg-${segIdx % segments.length})`}
                            pointerEvents="none"
                          />
                        );
                      });
                    })()}
                </g>
              );
            })}
            <ChartXLabels layout={layout} labels={axisLabels} activeIndex={activeAxis} />
          </svg>
          <ChartTooltip x={tooltipPos.x} y={tooltipPos.y} visible={hoverIndex !== null}>
            {hoverIndex !== null && (
              <>
                <div className="mb-1.5 text-[12px] uppercase tracking-[0.12em] text-foreground/72">
                  {dayLabel(hoverIndex, windowDays)}
                </div>
                <div className="space-y-1">
                  <ChartTooltipRow label="Total" value={dailyTotals[hoverIndex] ?? 0} />
                  {segments
                    .filter((seg) => (seg.values[hoverIndex] ?? 0) > 0)
                    .map((seg, i) => (
                      <ChartTooltipRow
                        key={seg.id}
                        label={seg.label}
                        value={seg.values[hoverIndex] ?? 0}
                        color={`hsl(${[188, 258, 168, 205][i % 4]}, 58%, 58%)`}
                      />
                    ))}
                </div>
              </>
            )}
          </ChartTooltip>
        </div>
      )}
    </ChartCard>
  );
}
