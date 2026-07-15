"use client";

import { useMemo, useState } from "react";
import { rankedBarInsightPayload } from "@/lib/dashboard-chart-insight-facts";
import { CHART_BAR_REST, chartInk } from "./chart-theme";
import {
  ChartCard,
  ChartDefs,
  ChartGlowPoint,
  ChartTooltip,
  ChartTooltipRow,
  useChartUid,
} from "./chart-interactive";

export interface RankedBarRow {
  id: string;
  label: string;
  count: number;
}

export interface RankedBarChartProps {
  title: string;
  rows: RankedBarRow[];
  emptyMessage?: string;
  windowDays?: number;
}

export function RankedBarChart({
  title,
  rows,
  emptyMessage = "No data in this window.",
  windowDays = 7,
}: RankedBarChartProps) {
  const uid = useChartUid();
  const max = Math.max(...rows.map((r) => r.count), 1);
  const chartW = 400;
  const rowH = 32;
  const padLeft = 124;
  const padRight = 40;
  const barArea = chartW - padLeft - padRight;
  const chartH = Math.max(rows.length * rowH + 16, 48);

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
    () => (rows.length > 0 ? rankedBarInsightPayload(rows, title, windowDays) : undefined),
    [rows, title, windowDays]
  );

  return (
    <ChartCard label={title} insight={insight}>
      {rows.length === 0 ? (
        <p className="text-[14px] text-foreground/78">{emptyMessage}</p>
      ) : (
        <div className="relative">
          <svg
            viewBox={`0 0 ${chartW} ${chartH}`}
            className="block w-full"
            style={{ height: chartH }}
            role="img"
            aria-label={title}
          >
            <ChartDefs uid={uid} />
            {rows.map((row, i) => {
              const y = 8 + i * rowH;
              const w = (row.count / max) * barArea;
              const active = hoverIndex === i;
              const dimmed = hoverIndex !== null && !active;
              const barEnd = padLeft + Math.max(w, row.count > 0 ? 4 : 0);
              return (
                <g
                  key={row.id}
                  onMouseEnter={(e) => onRowHover(i, e)}
                  onMouseMove={(e) => onRowHover(i, e)}
                  onMouseLeave={() => onRowHover(null)}
                  className="cursor-crosshair"
                >
                  <text
                    x={0}
                    y={y + rowH / 2}
                    dominantBaseline="middle"
                    fontSize={12}
                    fill={active ? chartInk(0.95) : chartInk(0.72)}
                  >
                    {truncateLabel(row.label, 16)}
                  </text>
                  <rect
                    x={padLeft}
                    y={y + 7}
                    width={Math.max(w, row.count > 0 ? 4 : 0)}
                    height={rowH - 14}
                    rx={4}
                    fill={active ? `url(#${uid}-accent-bar)` : CHART_BAR_REST}
                    opacity={dimmed ? 0.4 : 1}
                  />
                  {active && row.count > 0 && (
                    <ChartGlowPoint
                      cx={barEnd}
                      cy={y + rowH / 2}
                      value={row.count}
                      glowId={uid}
                      showBadge={false}
                    />
                  )}
                  <text
                    x={padLeft + barArea + 6}
                    y={y + rowH / 2}
                    dominantBaseline="middle"
                    fontSize={11}
                    fontFamily="ui-monospace, monospace"
                    fill={active ? chartInk(0.9) : chartInk(0.55)}
                  >
                    {row.count}
                  </text>
                </g>
              );
            })}
          </svg>
          <ChartTooltip x={tooltipPos.x} y={tooltipPos.y} visible={hoverIndex !== null}>
            {hoverIndex !== null && rows[hoverIndex] && (
              <>
                <div className="mb-1 text-[12px] uppercase tracking-[0.12em] text-foreground/72">
                  {rows[hoverIndex].label}
                </div>
                <ChartTooltipRow label="Count" value={rows[hoverIndex].count} />
              </>
            )}
          </ChartTooltip>
        </div>
      )}
    </ChartCard>
  );
}

function truncateLabel(label: string, max: number): string {
  if (label.length <= max) return label;
  return `${label.slice(0, max - 1)}…`;
}
