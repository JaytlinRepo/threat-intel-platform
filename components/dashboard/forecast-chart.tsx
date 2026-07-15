"use client";

import { useMemo } from "react";
import type { ForecastResult } from "@/lib/forecast";
import { forecastInsightPayload } from "@/lib/dashboard-chart-insight-facts";
import { smoothLinePath } from "./chart-path";
import { chartInk } from "./chart-theme";
import {
  ChartCard,
  ChartDefs,
  ChartGlowPoint,
  ChartHighlightCurtain,
  ChartPoint,
  ChartTooltip,
  ChartTooltipRow,
  ChartYGrid,
  DEFAULT_CHART_LAYOUT,
  chartXForIndex,
  chartYForValue,
  useChartHover,
  useChartUid,
  type ChartLayout,
} from "./chart-interactive";
import { TooltipInfo } from "@/components/ui/tooltip-info";

export interface ForecastChartProps {
  forecast: ForecastResult;
  label: string;
  height?: number;
  windowDays?: number;
  projectDays?: number;
}

export function ForecastChart({
  forecast,
  label,
  height = 200,
  windowDays = 30,
  projectDays = 14,
}: ForecastChartProps) {
  const uid = useChartUid();
  const layout: ChartLayout = { ...DEFAULT_CHART_LAYOUT, height, padBottom: 28 };
  const points = forecast.points;
  const pointCount = points.length;

  const yValues = points.flatMap((p) => [p.value, p.low, p.high]);
  const minY = Math.min(...yValues, 0);
  const maxY = Math.max(...yValues, 1);

  const { svgRef, hoverIndex, tooltipPos, onMouseMove, onMouseLeave } = useChartHover(
    pointCount,
    layout
  );

  const historical = points.filter((p) => !p.projected);
  const projected = points.filter((p) => p.projected);

  const xOf = (idx: number) => chartXForIndex(idx, pointCount, layout);
  const yOf = (v: number) => chartYForValue(v, minY, maxY, layout);

  const historicalPath = useMemo(() => {
    if (!historical.length) return "";
    const pts = historical.map((p) => ({ x: xOf(points.indexOf(p)), y: yOf(p.value) }));
    return smoothLinePath(pts);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historical, points, minY, maxY]);

  const projectedPath = useMemo(() => {
    if (!projected.length || !historical.length) return "";
    const last = historical[historical.length - 1]!;
    const seg = [last, ...projected];
    const pts = seg.map((p) => ({ x: xOf(points.indexOf(p)), y: yOf(p.value) }));
    return smoothLinePath(pts);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historical, projected, points, minY, maxY]);

  const bandPath = useMemo(() => {
    if (!projected.length) return "";
    const upper = projected.map((p) => `${xOf(points.indexOf(p))} ${yOf(p.high)}`).join(" L ");
    const lower = [...projected]
      .reverse()
      .map((p) => `${xOf(points.indexOf(p))} ${yOf(p.low)}`)
      .join(" L ");
    return `M ${upper} L ${lower} Z`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projected, points, minY, maxY]);

  const projectionStartX = historical.length
    ? xOf(points.indexOf(historical[historical.length - 1]!))
    : layout.padLeft;

  const hovered = hoverIndex !== null ? points[hoverIndex] : null;

  const insight = useMemo(
    () => forecastInsightPayload(forecast, label, windowDays, projectDays),
    [forecast, label, windowDays, projectDays]
  );

  return (
    <ChartCard
      label={label}
      insight={insight}
      aside={
        <div className="flex items-center gap-2">
          <TooltipInfo>
            Solid line is observed; dashed line projects the linear trend. The band shows the 95%
            prediction interval.
          </TooltipInfo>
          {projected.length > 0 ? (
            <span className="text-[12px] text-foreground/72">+{projected.length}d projected</span>
          ) : null}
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
          aria-label={`${label} historical and projected`}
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

          {projected.length > 0 && (
            <line
              x1={projectionStartX}
              x2={projectionStartX}
              y1={layout.padTop}
              y2={layout.height - layout.padBottom}
              stroke={chartInk(0.18)}
              strokeDasharray="2 3"
            />
          )}

          {bandPath && <path d={bandPath} fill={`url(#${uid}-area)`} />}
          {historicalPath && (
            <path
              d={historicalPath}
              fill="none"
              stroke={`url(#${uid}-accent-line)`}
              strokeWidth={2.75}
              strokeLinecap="round"
            />
          )}
          {projectedPath && (
            <path
              d={projectedPath}
              fill="none"
              stroke={`url(#${uid}-accent-line)`}
              strokeWidth={1.75}
              strokeDasharray="5 5"
              opacity={0.75}
              strokeLinecap="round"
            />
          )}

          {points.map((p, i) => (
            <ChartPoint
              key={i}
              cx={xOf(i)}
              cy={yOf(p.value)}
              color={chartInk(0.5)}
              active={hoverIndex === i}
            />
          ))}

          {hovered && hoverIndex !== null && (
            <ChartGlowPoint
              cx={xOf(hoverIndex)}
              cy={yOf(hovered.value)}
              value={Math.round(hovered.value)}
              glowId={uid}
            />
          )}

          <text
            x={layout.padLeft}
            y={layout.height - 6}
            fontSize={11}
            fontFamily="ui-monospace, monospace"
            fill={chartInk(0.5)}
          >
            {historical.length}d ago
          </text>
          <text
            x={projectionStartX}
            y={layout.height - 6}
            textAnchor="middle"
            fontSize={11}
            fontFamily="ui-monospace, monospace"
            fill={chartInk(0.5)}
          >
            today
          </text>
          {projected.length > 0 && (
            <text
              x={layout.width - layout.padRight}
              y={layout.height - 6}
              textAnchor="end"
              fontSize={11}
              fontFamily="ui-monospace, monospace"
              fill={chartInk(0.5)}
            >
              +{projected.length}d
            </text>
          )}
        </svg>
        <ChartTooltip x={tooltipPos.x} y={tooltipPos.y} visible={hovered !== null}>
          {hovered && (
            <>
              <div className="mb-1 text-[12px] uppercase tracking-[0.12em] text-foreground/72">
                {hovered.projected ? "Projected" : "Observed"}
              </div>
              <ChartTooltipRow
                label="Value"
                value={Math.round(hovered.value * 10) / 10}
              />
              {hovered.projected && (
                <ChartTooltipRow
                  label="95% band"
                  value={`${Math.round(hovered.low)} – ${Math.round(hovered.high)}`}
                />
              )}
            </>
          )}
        </ChartTooltip>
      </div>
    </ChartCard>
  );
}
