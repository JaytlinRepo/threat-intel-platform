"use client";

import { useMemo } from "react";
import type { MetricSeries } from "@/lib/dashboard-charts";
import { multiMetricInsightPayload } from "@/lib/dashboard-chart-insight-facts";
import { smoothLinePath } from "./chart-path";
import { chartSeriesColor } from "./chart-theme";
import {
  ChartCard,
  ChartDefs,
  ChartGlowPoint,
  ChartHighlightCurtain,
  ChartPoint,
  ChartTooltip,
  ChartTooltipRow,
  ChartXLabels,
  ChartYGrid,
  DEFAULT_CHART_LAYOUT,
  chartXForIndex,
  chartYForValue,
  nearestAxisLabelIndex,
  useChartHover,
  useChartUid,
  type ChartLayout,
} from "./chart-interactive";
import { axisLabelsForWindow } from "./chart-utils";

export interface MultiMetricChartProps {
  series: MetricSeries[];
  windowDays: number;
  label?: string;
  height?: number;
}

function dayLabel(index: number, count: number): string {
  const daysAgo = count - 1 - index;
  if (daysAgo === 0) return "Today";
  if (daysAgo === 1) return "Yesterday";
  return `${daysAgo}d ago`;
}

export function MultiMetricChart({
  series,
  windowDays,
  label = "Indicator signals over time",
  height = 220,
}: MultiMetricChartProps) {
  const uid = useChartUid();
  const layout = useMemo(() => ({ ...DEFAULT_CHART_LAYOUT, height }), [height]);
  const pointCount = series[0]?.values.length ?? 0;
  const primary = series[0];

  const allValues = series.flatMap((s) => s.values);
  const minY = 0;
  const maxY = Math.max(...allValues, 1);

  const { svgRef, hoverIndex, tooltipPos, onMouseMove, onMouseLeave } = useChartHover(
    pointCount,
    layout
  );

  const paths = useMemo(() => {
    return series.map((s) => {
      if (s.values.length === 0) return "";
      const pts = s.values.map((v, i) => ({
        x: chartXForIndex(i, s.values.length, layout),
        y: chartYForValue(v, minY, maxY, layout),
      }));
      return smoothLinePath(pts);
    });
  }, [series, layout, minY, maxY]);

  const axisLabels = axisLabelsForWindow(windowDays);
  const activeAxis =
    hoverIndex !== null
      ? nearestAxisLabelIndex(hoverIndex, pointCount, axisLabels.length)
      : null;
  const strokeFor = (s: MetricSeries, i: number) => s.color || chartSeriesColor(i);

  const primaryHover =
    hoverIndex !== null && primary ? primary.values[hoverIndex] : undefined;

  const insight = useMemo(
    () =>
      multiMetricInsightPayload(
        series.map((s) => ({ id: s.id, label: s.label, values: s.values })),
        label,
        windowDays
      ),
    [series, label, windowDays]
  );

  return (
    <ChartCard
      label={label}
      insight={insight}
      footer={
        <div className="mt-3 flex flex-wrap gap-4 border-t border-foreground/10 pt-3 text-[13px] text-foreground/82">
          {series.map((s, i) => (
            <span key={s.id} className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-0.5 w-5 rounded-full"
                style={{
                  background:
                    i === 0
                      ? `linear-gradient(90deg, hsl(188,62%,72%), hsl(258,52%,62%))`
                      : strokeFor(s, i),
                  opacity: i === 0 ? 1 : 0.7,
                }}
              />
              {s.label}
            </span>
          ))}
        </div>
      }
    >
      <div className="relative">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          className="block w-full cursor-crosshair"
          style={{ height: layout.height }}
          role="img"
          aria-label={label}
          onMouseMove={onMouseMove}
          onMouseLeave={onMouseLeave}
        >
          <ChartDefs uid={uid} />
          <ChartYGrid layout={layout} minY={minY} maxY={maxY} />
          {hoverIndex !== null && (
            <ChartHighlightCurtain
              layout={layout}
              index={hoverIndex}
              count={pointCount}
              mode="line"
            />
          )}
          {series.map((s, i) =>
            paths[i] ? (
              <path
                key={s.id}
                d={paths[i]}
                fill="none"
                stroke={i === 0 ? `url(#${uid}-accent-line)` : strokeFor(s, i)}
                strokeWidth={i === 0 ? 2.75 : 1.25}
                opacity={
                  hoverIndex === null
                    ? i === 0
                      ? 1
                      : 0.72
                    : i === 0
                      ? 1
                      : 0.35
                }
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : null
          )}
          {series.map((s, si) =>
            si === 0
              ? null
              : s.values.map((v, i) => (
                  <ChartPoint
                    key={`${s.id}-${i}`}
                    cx={chartXForIndex(i, s.values.length, layout)}
                    cy={chartYForValue(v, minY, maxY, layout)}
                    color={strokeFor(s, si)}
                    active={hoverIndex === i}
                  />
                ))
          )}
          {hoverIndex !== null && primary && primaryHover !== undefined && (
            <ChartGlowPoint
              cx={chartXForIndex(hoverIndex, pointCount, layout)}
              cy={chartYForValue(primaryHover, minY, maxY, layout)}
              value={primaryHover}
              glowId={uid}
            />
          )}
          <ChartXLabels layout={layout} labels={axisLabels} activeIndex={activeAxis} />
        </svg>
        <ChartTooltip x={tooltipPos.x} y={tooltipPos.y} visible={hoverIndex !== null}>
          {hoverIndex !== null && (
            <>
              <div className="mb-1.5 text-[12px] uppercase tracking-[0.12em] text-foreground/72">
                {dayLabel(hoverIndex, pointCount)}
              </div>
              <div className="space-y-1">
                {series.map((s, i) => (
                  <ChartTooltipRow
                    key={s.id}
                    label={s.label}
                    value={s.values[hoverIndex] ?? 0}
                    color={strokeFor(s, i)}
                  />
                ))}
              </div>
            </>
          )}
        </ChartTooltip>
      </div>
    </ChartCard>
  );
}
