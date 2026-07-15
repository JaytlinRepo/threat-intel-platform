"use client";

import { useMemo, useState } from "react";
import { dailyVolumeInsightPayload } from "@/lib/dashboard-chart-insight-facts";
import { CHART_BAR_REST } from "./chart-theme";
import {
  ChartCard,
  ChartDefs,
  ChartGlowPoint,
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

export interface DailyVolumeChartProps {
  series: number[];
  label?: string;
  windowDays?: number;
  height?: number;
}

function dayLabel(index: number, count: number): string {
  const daysAgo = count - 1 - index;
  if (daysAgo === 0) return "Today";
  if (daysAgo === 1) return "Yesterday";
  return `${daysAgo}d ago`;
}

export function DailyVolumeChart({
  series,
  label = "Indicators per day",
  windowDays = series.length,
  height = 200,
}: DailyVolumeChartProps) {
  const uid = useChartUid();
  const layout: ChartLayout = { ...DEFAULT_CHART_LAYOUT, height };
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 });

  const minY = 0;
  const maxY = Math.max(...series, 1);
  const { innerH } = chartInner(layout);
  const axisLabels = axisLabelsForWindow(windowDays);
  const activeAxis =
    hoverIndex !== null
      ? nearestAxisLabelIndex(hoverIndex, series.length, axisLabels.length)
      : null;

  const insight = useMemo(
    () => dailyVolumeInsightPayload(series, label, windowDays),
    [series, label, windowDays]
  );

  const onBarHover = (index: number | null, e?: React.MouseEvent) => {
    setHoverIndex(index);
    if (index !== null && e?.currentTarget) {
      const container = e.currentTarget.closest(".relative");
      if (container instanceof HTMLElement) {
        const r = container.getBoundingClientRect();
        setTooltipPos({ x: e.clientX - r.left, y: e.clientY - r.top });
      }
    }
  };

  return (
    <ChartCard label={label} insight={insight}>
      <div className="relative">
        <svg
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          className="block w-full"
          style={{ height: layout.height }}
          role="img"
          aria-label={label}
        >
          <ChartDefs uid={uid} />
          <ChartYGrid layout={layout} minY={minY} maxY={maxY} />
          {hoverIndex !== null && (
            <ChartHighlightCurtain
              layout={layout}
              index={hoverIndex}
              count={series.length}
              mode="bar"
            />
          )}
          {series.map((v, i) => {
            const h = (v / maxY) * innerH;
            const { x, w } = chartBarSlot(i, series.length, layout);
            const y = layout.padTop + innerH - h;
            const active = hoverIndex === i;
            const dimmed = hoverIndex !== null && !active;
            return (
              <g key={i}>
                <rect
                  x={x}
                  y={y}
                  width={w}
                  height={Math.max(h, v > 0 ? 2 : 0)}
                  rx={3}
                  fill={active ? `url(#${uid}-accent-bar)` : CHART_BAR_REST}
                  opacity={dimmed ? 0.55 : 1}
                  onMouseEnter={(e) => onBarHover(i, e)}
                  onMouseMove={(e) => onBarHover(i, e)}
                  onMouseLeave={() => onBarHover(null)}
                  className="cursor-crosshair"
                />
                {active && v > 0 && (
                  <ChartGlowPoint
                    cx={x + w / 2}
                    cy={y}
                    value={v}
                    glowId={uid}
                    showBadge={false}
                  />
                )}
              </g>
            );
          })}
          <ChartXLabels layout={layout} labels={axisLabels} activeIndex={activeAxis} />
        </svg>
        <ChartTooltip x={tooltipPos.x} y={tooltipPos.y} visible={hoverIndex !== null}>
          {hoverIndex !== null && (
            <>
              <div className="mb-1 text-[12px] uppercase tracking-[0.12em] text-foreground/72">
                {dayLabel(hoverIndex, series.length)}
              </div>
              <ChartTooltipRow label="Count" value={series[hoverIndex] ?? 0} />
              {series[hoverIndex]! > 0 && (
                <div className="mt-1 text-center font-mono text-[13px] font-semibold text-white">
                  +{series[hoverIndex]}
                </div>
              )}
            </>
          )}
        </ChartTooltip>
      </div>
    </ChartCard>
  );
}
