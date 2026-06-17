"use client";

import { useMemo } from "react";
import type { MetricSeries } from "@/lib/dashboard-charts";
import { axisLabelsForWindow, formatChartTick } from "./chart-utils";

export interface MultiMetricChartProps {
  series: MetricSeries[];
  windowDays: number;
  label?: string;
  height?: number;
}

export function MultiMetricChart({
  series,
  windowDays,
  label = "Indicator signals over time",
  height = 200,
}: MultiMetricChartProps) {
  const chartW = 720;
  const chartH = height;
  const padTop = 16;
  const padBottom = 28;
  const padLeft = 40;
  const padRight = 12;
  const innerW = chartW - padLeft - padRight;
  const innerH = chartH - padTop - padBottom;

  const allValues = series.flatMap((s) => s.values);
  const minY = 0;
  const maxY = Math.max(...allValues, 1);
  const yRange = maxY - minY;

  const xOf = (idx: number, len: number) =>
    padLeft + (idx / Math.max(len - 1, 1)) * innerW;
  const yOf = (v: number) => padTop + innerH - ((v - minY) / yRange) * innerH;

  const paths = useMemo(
    () =>
      series.map((s) => {
        if (s.values.length === 0) return "";
        return (
          "M " +
          s.values.map((v, i) => `${xOf(i, s.values.length)} ${yOf(v)}`).join(" L ")
        );
      }),
  // eslint-disable-next-line react-hooks/exhaustive-deps
    [series, maxY]
  );

  const ticks = Array.from({ length: 4 }, (_, i) => (maxY * i) / 3);
  const axisLabels = axisLabelsForWindow(windowDays);

  return (
    <div className="rounded-xl border border-white/10 bg-card p-4">
      <div className="mb-2 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
        {label}
      </div>
      <svg
        viewBox={`0 0 ${chartW} ${chartH}`}
        className="block w-full"
        style={{ height: chartH }}
        role="img"
        aria-label={label}
      >
        {ticks.map((t, i) => {
          const y = yOf(t);
          return (
            <g key={i}>
              <line
                x1={padLeft}
                x2={chartW - padRight}
                y1={y}
                y2={y}
                stroke="rgba(214, 216, 216, 0.05)"
              />
              <text
                x={padLeft - 6}
                y={y}
                textAnchor="end"
                dominantBaseline="middle"
                fontSize={11}
                fontFamily="ui-monospace, monospace"
                fill="rgba(214, 216, 216, 0.55)"
              >
                {formatChartTick(t)}
              </text>
            </g>
          );
        })}
        {series.map((s, i) =>
          paths[i] ? (
            <path
              key={s.id}
              d={paths[i]}
              fill="none"
              stroke={s.color}
              strokeWidth={1.75}
              opacity={0.92}
            />
          ) : null
        )}
        <line
          x1={padLeft}
          x2={chartW - padRight}
          y1={chartH - padBottom}
          y2={chartH - padBottom}
          stroke="rgba(214, 216, 216, 0.18)"
        />
        {axisLabels.map((lbl, i) => (
          <text
            key={lbl}
            x={padLeft + (i / Math.max(axisLabels.length - 1, 1)) * innerW}
            y={chartH - 8}
            textAnchor={i === 0 ? "start" : i === axisLabels.length - 1 ? "end" : "middle"}
            fontSize={11}
            fontFamily="ui-monospace, monospace"
            fill="rgba(214, 216, 216, 0.55)"
          >
            {lbl}
          </text>
        ))}
      </svg>
      <div className="mt-3 flex flex-wrap gap-4 text-[12px] text-[#D6D8D8]/75">
        {series.map((s) => (
          <span key={s.id} className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-0.5 w-4 rounded-full"
              style={{ backgroundColor: s.color }}
            />
            {s.label}
          </span>
        ))}
      </div>
    </div>
  );
}
