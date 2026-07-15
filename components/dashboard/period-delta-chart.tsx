"use client";

import { useMemo, useState } from "react";
import type { WindowMetricSnapshot } from "@/lib/dashboard-charts";
import { periodDeltaInsightPayload } from "@/lib/dashboard-chart-insight-facts";
import { CHART_BAR_REST, chartInk } from "./chart-theme";
import {
  ChartCard,
  ChartDefs,
  ChartTooltip,
  ChartTooltipRow,
  useChartUid,
} from "./chart-interactive";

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
  const uid = useChartUid();
  const chartW = 720;
  const rowH = 44;
  const padLeft = 172;
  const padRight = 56;
  const barArea = chartW - padLeft - padRight;
  const chartH = snapshots.length * rowH + 24;
  const maxVal = Math.max(...snapshots.flatMap((s) => [s.current, s.prior]), 1);

  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 });

  const onRowHover = (index: number | null, e?: React.MouseEvent) => {
    setHoverIndex(index);
    if (index !== null && e) {
      const container = e.currentTarget.closest(".relative");
      if (container instanceof HTMLElement) {
        const r = container.getBoundingClientRect();
        setTooltipPos({ x: e.clientX - r.left, y: e.clientY - r.top });
      }
    }
  };

  const insight = useMemo(
    () => periodDeltaInsightPayload(snapshots, title, windowDays),
    [snapshots, title, windowDays]
  );

  return (
    <ChartCard
      label={title}
      insight={insight}
      aside={
        <span className="text-[12px] text-foreground/72">
          Last {windowDays}d vs prior {windowDays}d
        </span>
      }
      footer={
        <div className="mt-2 flex gap-4 text-[13px] text-foreground/78">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-2 w-3 rounded-sm"
              style={{ backgroundColor: CHART_BAR_REST }}
            />
            Prior
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-2 w-3 rounded-sm"
              style={{ background: `linear-gradient(180deg, hsl(188,65%,70%), hsl(200,58%,46%))` }}
            />
            Current
          </span>
        </div>
      }
    >
      <div className="relative">
        <svg
          viewBox={`0 0 ${chartW} ${chartH}`}
          className="block w-full"
          style={{ height: chartH }}
          role="img"
          aria-label={title}
        >
          <ChartDefs uid={uid} />
          {snapshots.map((snap, i) => {
            const y = 12 + i * rowH;
            const priorW = (snap.prior / maxVal) * barArea;
            const currentW = (snap.current / maxVal) * barArea;
            const active = hoverIndex === i;
            const dimmed = hoverIndex !== null && !active;
            return (
              <g
                key={snap.label}
                onMouseEnter={(e) => onRowHover(i, e)}
                onMouseMove={(e) => onRowHover(i, e)}
                onMouseLeave={() => onRowHover(null)}
                className="cursor-crosshair"
              >
                {active && (
                  <rect
                    x={padLeft - 8}
                    y={y - 4}
                    width={barArea + padRight}
                    height={rowH}
                    fill={chartInk(0.06)}
                    rx={6}
                  />
                )}
                <text
                  x={0}
                  y={y + rowH / 2 - 4}
                  fontSize={12}
                  fill={active ? chartInk(0.95) : chartInk(0.75)}
                >
                  {snap.label}
                </text>
                <rect
                  x={padLeft}
                  y={y}
                  width={Math.max(priorW, snap.prior > 0 ? 3 : 0)}
                  height={12}
                  rx={2}
                  fill={CHART_BAR_REST}
                  opacity={dimmed ? 0.45 : 0.85}
                />
                <rect
                  x={padLeft}
                  y={y + 18}
                  width={Math.max(currentW, snap.current > 0 ? 3 : 0)}
                  height={12}
                  rx={2}
                  fill={`url(#${uid}-accent-bar)`}
                  opacity={dimmed ? 0.45 : 1}
                />
                <text
                  x={padLeft + barArea + 8}
                  y={y + rowH / 2}
                  dominantBaseline="middle"
                  fontSize={11}
                  fontFamily="ui-monospace, monospace"
                  fill={active ? chartInk(0.9) : chartInk(0.55)}
                >
                  {snap.delta >= 0 ? "+" : ""}
                  {snap.delta}
                </text>
              </g>
            );
          })}
        </svg>
        <ChartTooltip x={tooltipPos.x} y={tooltipPos.y} visible={hoverIndex !== null}>
          {hoverIndex !== null && snapshots[hoverIndex] && (
            <>
              <div className="mb-1.5 text-[12px] uppercase tracking-[0.12em] text-foreground/72">
                {snapshots[hoverIndex].label}
              </div>
              <ChartTooltipRow label="Prior" value={snapshots[hoverIndex].prior} />
              <ChartTooltipRow label="Current" value={snapshots[hoverIndex].current} />
              <ChartTooltipRow label="Delta" value={snapshots[hoverIndex].delta} />
            </>
          )}
        </ChartTooltip>
      </div>
    </ChartCard>
  );
}
