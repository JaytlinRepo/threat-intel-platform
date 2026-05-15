"use client";

// ForecastChart — historical line, dashed continuation for the projection,
// translucent confidence band for the prediction interval. Renders pure data;
// the analyst draws their own conclusion (§10.3 — forecasting via visualization).

import { useMemo } from "react";
import type { ForecastResult } from "@/lib/forecast";

export interface ForecastChartProps {
  forecast: ForecastResult;
  /** Y-axis label, e.g. "Indicators / day". */
  label: string;
  /** Color of the historical line + projected continuation. CSS color string. */
  color?: string;
  /** Height in pixels. Default 160. */
  height?: number;
}

export function ForecastChart({
  forecast,
  label,
  color = "rgb(125 211 252)",
  height = 160,
}: ForecastChartProps) {
  const chartW = 720;
  const chartH = height;
  const padTop = 12;
  const padBottom = 24;
  const padLeft = 36;
  const padRight = 12;

  const innerW = chartW - padLeft - padRight;
  const innerH = chartH - padTop - padBottom;

  const points = forecast.points;
  const yValues = points.flatMap((p) => [p.value, p.low, p.high]);
  const minY = Math.min(...yValues, 0);
  const maxY = Math.max(...yValues, 1);
  const yRange = Math.max(maxY - minY, 1);

  const xOf = (idx: number) => padLeft + (idx / Math.max(points.length - 1, 1)) * innerW;
  const yOf = (v: number) => padTop + innerH - ((v - minY) / yRange) * innerH;

  const historical = points.filter((p) => !p.projected);
  const projected = points.filter((p) => p.projected);

  const historicalPath = useMemo(
    () =>
      historical.length
        ? "M " +
          historical
            .map((p) => `${xOf(points.indexOf(p))} ${yOf(p.value)}`)
            .join(" L ")
        : "",
    // xOf/yOf are stable closures inside this render; depend on points.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [historical]
  );
  const projectedPath = useMemo(() => {
    if (!projected.length || !historical.length) return "";
    const last = historical[historical.length - 1];
    const seg = [last, ...projected];
    return (
      "M " +
      seg.map((p) => `${xOf(points.indexOf(p))} ${yOf(p.value)}`).join(" L ")
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historical, projected]);

  const bandPath = useMemo(() => {
    if (!projected.length) return "";
    const upper = projected
      .map((p) => `${xOf(points.indexOf(p))} ${yOf(p.high)}`)
      .join(" L ");
    const lower = [...projected]
      .reverse()
      .map((p) => `${xOf(points.indexOf(p))} ${yOf(p.low)}`)
      .join(" L ");
    return `M ${upper} L ${lower} Z`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projected]);

  // Y-axis ticks — sparse and aligned to the data range
  const ticks = useMemo(() => {
    const count = 4;
    return Array.from({ length: count + 1 }, (_, i) => minY + (yRange * i) / count);
  }, [minY, yRange]);

  // Vertical separator between historical and projected
  const projectionStartX = historical.length
    ? xOf(points.indexOf(historical[historical.length - 1]))
    : padLeft;

  return (
    <div className="rounded-xl border border-white/10 bg-card p-4">
      <div className="mb-2 flex items-center justify-between">
        <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">{label}</div>
        <div className="text-[11px] text-[#D6D8D8]/55">
          {projected.length > 0 && `Projected ${projected.length}d`}
        </div>
      </div>
      <svg
        viewBox={`0 0 ${chartW} ${chartH}`}
        className="block w-full"
        style={{ height: chartH }}
        role="img"
        aria-label={`${label} historical and projected`}
      >
        {/* Gridlines + Y ticks */}
        {ticks.map((t, i) => (
          <g key={i}>
            <line
              x1={padLeft}
              x2={chartW - padRight}
              y1={yOf(t)}
              y2={yOf(t)}
              stroke="rgba(214, 216, 216, 0.05)"
            />
            <text
              x={padLeft - 6}
              y={yOf(t)}
              textAnchor="end"
              dominantBaseline="middle"
              fontSize={11}
              fontFamily="ui-monospace, monospace"
              fill="rgba(214, 216, 216, 0.55)"
            >
              {formatTick(t)}
            </text>
          </g>
        ))}

        {/* Projection-start separator */}
        {projected.length > 0 && (
          <line
            x1={projectionStartX}
            x2={projectionStartX}
            y1={padTop}
            y2={chartH - padBottom}
            stroke="rgba(214, 216, 216, 0.25)"
            strokeDasharray="2 3"
          />
        )}

        {/* Confidence band (under the line so the line stays crisp) */}
        {bandPath && <path d={bandPath} fill={color} fillOpacity={0.12} />}

        {/* Historical line */}
        {historicalPath && (
          <path d={historicalPath} fill="none" stroke={color} strokeWidth={1.5} />
        )}

        {/* Projected continuation — dashed */}
        {projectedPath && (
          <path
            d={projectedPath}
            fill="none"
            stroke={color}
            strokeWidth={1.5}
            strokeDasharray="4 4"
          />
        )}

        {/* X-axis baseline + axis labels */}
        <line
          x1={padLeft}
          x2={chartW - padRight}
          y1={chartH - padBottom}
          y2={chartH - padBottom}
          stroke="rgba(214, 216, 216, 0.18)"
        />
        <text
          x={padLeft}
          y={chartH - 6}
          fontSize={11}
          fontFamily="ui-monospace, monospace"
          fill="rgba(214, 216, 216, 0.55)"
        >
          {historical.length}d ago
        </text>
        <text
          x={projectionStartX}
          y={chartH - 6}
          textAnchor="middle"
          fontSize={11}
          fontFamily="ui-monospace, monospace"
          fill="rgba(214, 216, 216, 0.55)"
        >
          today
        </text>
        {projected.length > 0 && (
          <text
            x={chartW - padRight}
            y={chartH - 6}
            textAnchor="end"
            fontSize={11}
            fontFamily="ui-monospace, monospace"
            fill="rgba(214, 216, 216, 0.55)"
          >
            +{projected.length}d
          </text>
        )}
      </svg>
      <p className="mt-2 text-[11px] leading-snug text-[#D6D8D8]/55">
        Solid line is observed; dashed line projects the linear trend. The band shows the 95%
        prediction interval — it widens with distance because uncertainty compounds.
      </p>
    </div>
  );
}

function formatTick(value: number): string {
  if (Math.abs(value) >= 1000) return `${(value / 1000).toFixed(1)}k`;
  if (Number.isInteger(value)) return value.toString();
  return value.toFixed(1);
}
