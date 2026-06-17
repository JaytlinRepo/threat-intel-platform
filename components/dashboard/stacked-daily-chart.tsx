"use client";

import type { DailyActivityStacks } from "@/lib/dashboard-charts";
import { axisLabelsForWindow } from "./chart-utils";

export interface StackedDailyChartProps {
  data: DailyActivityStacks;
  label?: string;
  height?: number;
}

export function StackedDailyChart({
  data,
  label = "Activity class mix per day",
  height = 180,
}: StackedDailyChartProps) {
  const { windowDays, segments } = data;
  const chartW = 720;
  const chartH = height;
  const padTop = 12;
  const padBottom = 28;
  const padLeft = 36;
  const padRight = 12;
  const innerW = chartW - padLeft - padRight;
  const innerH = chartH - padTop - padBottom;

  const dailyTotals = Array.from({ length: windowDays }, (_, day) =>
    segments.reduce((s, seg) => s + (seg.values[day] ?? 0), 0)
  );
  const maxY = Math.max(...dailyTotals, 1);
  const barWidth = innerW / Math.max(windowDays, 1);
  const gap = barWidth * 0.22;
  const w = barWidth - gap;
  const axisLabels = axisLabelsForWindow(windowDays);

  return (
    <div className="rounded-xl border border-white/10 bg-card p-4">
      <div className="mb-2 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
        {label}
      </div>
      {segments.length === 0 ? (
        <p className="text-[13px] text-[#D6D8D8]/65">No activity breakdown in this window.</p>
      ) : (
        <>
          <svg
            viewBox={`0 0 ${chartW} ${chartH}`}
            className="block w-full"
            style={{ height: chartH }}
            role="img"
            aria-label={label}
          >
            {Array.from({ length: windowDays }, (_, day) => {
              const x = padLeft + day * barWidth + gap / 2;
              let y = padTop + innerH;
              return (
                <g key={day}>
                  {segments.map((seg) => {
                    const v = seg.values[day] ?? 0;
                    if (v === 0) return null;
                    const h = (v / maxY) * innerH;
                    y -= h;
                    return (
                      <rect
                        key={seg.id}
                        x={x}
                        y={y}
                        width={w}
                        height={h}
                        fill={seg.color}
                        opacity={0.9}
                      />
                    );
                  })}
                </g>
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
          <div className="mt-3 flex flex-wrap gap-3 text-[12px] text-[#D6D8D8]/75">
            {segments.map((seg) => (
              <span key={seg.id} className="inline-flex items-center gap-1.5">
                <span
                  className="inline-block h-2 w-2 rounded-[2px]"
                  style={{ backgroundColor: seg.color }}
                />
                <span className="capitalize">{seg.label}</span>
              </span>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
