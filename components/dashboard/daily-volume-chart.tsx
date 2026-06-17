"use client";

import { axisLabelsForWindow } from "./chart-utils";

export interface DailyVolumeChartProps {
  /** Per-day counts, oldest → newest. */
  series: number[];
  label?: string;
  windowDays?: number;
  color?: string;
  height?: number;
}

export function DailyVolumeChart({
  series,
  label = "Indicators per day",
  windowDays = series.length,
  color = "rgb(125 211 252)",
  height = 160,
}: DailyVolumeChartProps) {
  const chartW = 720;
  const chartH = height;
  const padTop = 12;
  const padBottom = 28;
  const padLeft = 36;
  const padRight = 12;
  const innerW = chartW - padLeft - padRight;
  const innerH = chartH - padTop - padBottom;

  const maxY = Math.max(...series, 1);
  const barWidth = innerW / Math.max(series.length, 1);
  const gap = barWidth * 0.22;
  const w = barWidth - gap;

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
          const y = padTop + innerH - (t / maxY) * innerH;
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
                {Math.round(t)}
              </text>
            </g>
          );
        })}
        {series.map((v, i) => {
          const h = (v / maxY) * innerH;
          const x = padLeft + i * barWidth + gap / 2;
          const y = padTop + innerH - h;
          return (
            <rect
              key={i}
              x={x}
              y={y}
              width={w}
              height={Math.max(h, v > 0 ? 2 : 0)}
              rx={2}
              fill={color}
              opacity={0.88}
            />
          );
        })}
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
    </div>
  );
}
