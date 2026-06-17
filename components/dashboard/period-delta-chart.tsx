"use client";

import type { WindowMetricSnapshot } from "@/lib/dashboard-charts";

export interface PeriodDeltaChartProps {
  snapshots: WindowMetricSnapshot[];
  windowDays: number;
  title?: string;
}

export function PeriodDeltaChart({
  snapshots,
  windowDays,
  title = "Current vs prior period",
}: PeriodDeltaChartProps) {
  const chartW = 720;
  const rowH = 36;
  const padLeft = 160;
  const padRight = 48;
  const barArea = chartW - padLeft - padRight;
  const chartH = snapshots.length * rowH + 24;
  const maxVal = Math.max(...snapshots.flatMap((s) => [s.current, s.prior]), 1);

  return (
    <div className="rounded-xl border border-white/10 bg-card p-4">
      <div className="mb-2 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
        {title}
      </div>
      <p className="mb-3 text-[12px] text-[#D6D8D8]/55">
        Last {windowDays} days vs the prior {windowDays} days
      </p>
      <svg
        viewBox={`0 0 ${chartW} ${chartH}`}
        className="block w-full"
        style={{ height: chartH }}
        role="img"
        aria-label={title}
      >
        {snapshots.map((snap, i) => {
          const y = 12 + i * rowH;
          const priorW = (snap.prior / maxVal) * barArea;
          const currentW = (snap.current / maxVal) * barArea;
          const deltaGood = snap.delta >= 0;
          return (
            <g key={snap.label}>
              <text
                x={0}
                y={y + rowH / 2 - 4}
                fontSize={12}
                fill="rgba(214, 216, 216, 0.85)"
              >
                {snap.label}
              </text>
              <rect
                x={padLeft}
                y={y}
                width={Math.max(priorW, snap.prior > 0 ? 3 : 0)}
                height={12}
                rx={2}
                fill="rgba(214, 216, 216, 0.35)"
              />
              <rect
                x={padLeft}
                y={y + 16}
                width={Math.max(currentW, snap.current > 0 ? 3 : 0)}
                height={12}
                rx={2}
                fill="rgb(125 211 252)"
                opacity={0.9}
              />
              <text
                x={padLeft + barArea + 8}
                y={y + rowH / 2}
                dominantBaseline="middle"
                fontSize={11}
                fontFamily="ui-monospace, monospace"
                fill={deltaGood ? "rgb(110 231 183)" : "rgb(252 211 77)"}
              >
                {snap.delta >= 0 ? "+" : ""}
                {snap.delta}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="mt-2 flex gap-4 text-[12px] text-[#D6D8D8]/65">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2 w-3 rounded-sm bg-white/35" />
          Prior period
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2 w-3 rounded-sm bg-sky-300/90" />
          Current period
        </span>
      </div>
    </div>
  );
}
