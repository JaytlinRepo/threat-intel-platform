"use client";

import { useMemo, useState } from "react";
import type { IndicatorType } from "@/lib/types";
import { typeMixInsightPayload } from "@/lib/dashboard-chart-insight-facts";
import { CHART_BAR_REST, chartHoverSegmentStops } from "./chart-theme";
import {
  ChartCard,
  ChartDefs,
  ChartTooltip,
  ChartTooltipRow,
  useChartUid,
} from "./chart-interactive";

const TYPE_LABELS: Record<IndicatorType, string> = {
  ip: "IP",
  domain: "Domain",
  url: "URL",
  hash_sha256: "SHA-256",
  hash_md5: "MD5",
  email: "Email",
};

export interface TypeMixChartProps {
  mix: Record<IndicatorType, number>;
  title?: string;
  windowDays?: number;
}

export function TypeMixChart({
  mix,
  title = "Indicator type mix",
  windowDays = 7,
}: TypeMixChartProps) {
  const uid = useChartUid();
  const rows = (Object.entries(mix) as Array<[IndicatorType, number]>)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1]);

  const total = rows.reduce((s, [, c]) => s + c, 0);
  const chartW = 400;
  const chartH = 32;

  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 });

  let x = 0;
  const segments = rows.map(([type, count], i) => {
    const w = (count / total) * chartW;
    const seg = { type, count, x, w, index: i };
    x += w;
    return seg;
  });

  const onSegHover = (index: number | null, e?: React.MouseEvent) => {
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
    () => (total > 0 ? typeMixInsightPayload(mix, title, windowDays) : undefined),
    [mix, title, windowDays, total]
  );

  return (
    <ChartCard label={title} insight={insight}>
      {total === 0 ? (
        <p className="text-[14px] text-foreground/78">No arrivals in this window.</p>
      ) : (
        <>
          <div className="relative">
            <svg
              viewBox={`0 0 ${chartW} ${chartH}`}
              className="block w-full overflow-hidden rounded-lg"
              style={{ height: chartH }}
              role="img"
              aria-label={title}
            >
              <ChartDefs uid={uid} segmentCount={rows.length} />
              {segments.map((seg) => {
                const active = hoverIndex === seg.index;
                const dimmed = hoverIndex !== null && !active;
                return (
                  <rect
                    key={seg.type}
                    x={seg.x}
                    y={0}
                    width={seg.w}
                    height={chartH}
                    fill={
                      active
                        ? `url(#${uid}-seg-${seg.index})`
                        : CHART_BAR_REST
                    }
                    opacity={dimmed ? 0.45 : active ? 1 : 0.85}
                    onMouseEnter={(e) => onSegHover(seg.index, e)}
                    onMouseMove={(e) => onSegHover(seg.index, e)}
                    onMouseLeave={() => onSegHover(null)}
                    className="cursor-crosshair"
                  />
                );
              })}
            </svg>
            <ChartTooltip x={tooltipPos.x} y={tooltipPos.y} visible={hoverIndex !== null}>
              {hoverIndex !== null && segments[hoverIndex] && (
                <>
                  <div className="mb-1 text-[12px] uppercase tracking-[0.12em] text-foreground/72">
                    {TYPE_LABELS[segments[hoverIndex].type]}
                  </div>
                  <ChartTooltipRow label="Count" value={segments[hoverIndex].count} />
                  <ChartTooltipRow
                    label="Share"
                    value={`${Math.round((segments[hoverIndex].count / total) * 100)}%`}
                  />
                </>
              )}
            </ChartTooltip>
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
            {segments.map((seg) => (
              <li
                key={seg.type}
                className="inline-flex items-center gap-1.5 text-[12px] text-foreground/75"
              >
                <span
                  className="inline-block h-2 w-2 rounded-[2px]"
                  style={{ backgroundColor: chartHoverSegmentStops(seg.index).from }}
                />
                <span>{TYPE_LABELS[seg.type]}</span>
                <span className="font-mono tabular-nums text-foreground/72">
                  {seg.count} · {Math.round((seg.count / total) * 100)}%
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </ChartCard>
  );
}
