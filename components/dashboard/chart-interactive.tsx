"use client";

import { useCallback, useId, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { ChartInsightPayload } from "@/lib/dashboard-chart-insight-types";
import { DashboardCard } from "./dashboard-card";
import { ChartInsightStrip } from "./chart-insight-strip";
import { DASHBOARD_EYEBROW, DASHBOARD_CAPTION } from "./dashboard-typography";
import {
  CHART_ACCENT,
  CHART_CURTAIN,
  CHART_GRID,
  CHART_TICK,
  chartHoverSegmentStops,
  chartInk,
} from "./chart-theme";
import { formatChartTick } from "./chart-utils";

export interface ChartLayout {
  width: number;
  height: number;
  padTop: number;
  padBottom: number;
  padLeft: number;
  padRight: number;
}

export const DEFAULT_CHART_LAYOUT: ChartLayout = {
  width: 720,
  height: 220,
  padTop: 20,
  padBottom: 36,
  padLeft: 48,
  padRight: 16,
};

export function chartInner(layout: ChartLayout) {
  return {
    innerW: layout.width - layout.padLeft - layout.padRight,
    innerH: layout.height - layout.padTop - layout.padBottom,
  };
}

export function chartXForIndex(index: number, count: number, layout: ChartLayout): number {
  const { innerW } = chartInner(layout);
  return layout.padLeft + (index / Math.max(count - 1, 1)) * innerW;
}

export function chartBarSlot(index: number, count: number, layout: ChartLayout) {
  const { innerW } = chartInner(layout);
  const barWidth = innerW / Math.max(count, 1);
  const gap = barWidth * 0.28;
  const w = barWidth - gap;
  const x = layout.padLeft + index * barWidth + gap / 2;
  return { x, w, barWidth };
}

export function chartIndexFromPointer(
  clientX: number,
  svg: SVGSVGElement,
  count: number,
  layout: ChartLayout
): number {
  const rect = svg.getBoundingClientRect();
  const relX = ((clientX - rect.left) / rect.width) * layout.width;
  const { innerW } = chartInner(layout);
  const t = (relX - layout.padLeft) / innerW;
  const idx = Math.round(t * (count - 1));
  return Math.max(0, Math.min(count - 1, idx));
}

export function chartYForValue(
  value: number,
  minY: number,
  maxY: number,
  layout: ChartLayout
): number {
  const { innerH } = chartInner(layout);
  const range = Math.max(maxY - minY, 1);
  return layout.padTop + innerH - ((value - minY) / range) * innerH;
}

export function nearestAxisLabelIndex(
  hoverIndex: number,
  pointCount: number,
  labelCount: number
): number {
  if (pointCount <= 1 || labelCount <= 1) return 0;
  return Math.round((hoverIndex / (pointCount - 1)) * (labelCount - 1));
}

export function useChartHover(pointCount: number, layout: ChartLayout) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 });

  const onMouseMove = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      if (!svgRef.current || pointCount < 1) return;
      const idx = chartIndexFromPointer(e.clientX, svgRef.current, pointCount, layout);
      setHoverIndex(idx);
      const container = svgRef.current.parentElement;
      if (container) {
        const r = container.getBoundingClientRect();
        setTooltipPos({ x: e.clientX - r.left, y: e.clientY - r.top });
      }
    },
    [pointCount, layout]
  );

  const onMouseLeave = useCallback(() => setHoverIndex(null), []);

  return { svgRef, hoverIndex, tooltipPos, onMouseMove, onMouseLeave };
}

export function ChartCard({
  label,
  children,
  footer,
  aside,
  insight,
}: {
  label: string;
  children: ReactNode;
  footer?: ReactNode;
  aside?: ReactNode;
  insight?: ChartInsightPayload;
}) {
  return (
    <DashboardCard>
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className={DASHBOARD_EYEBROW}>{label}</div>
        {aside}
      </div>
      {children}
      {footer}
      {insight ? <ChartInsightStrip payload={insight} /> : null}
    </DashboardCard>
  );
}

export function ChartDefs({
  uid,
  segmentCount = 8,
}: {
  uid: string;
  segmentCount?: number;
}) {
  return (
    <defs>
      <linearGradient id={`${uid}-accent-line`} x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="var(--chart-accent-line-from)" />
        <stop offset="100%" stopColor="var(--chart-accent-line-to)" />
      </linearGradient>
      <linearGradient id={`${uid}-accent-bar`} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="var(--chart-accent-bar-from)" />
        <stop offset="100%" stopColor="var(--chart-accent-bar-to)" />
      </linearGradient>
      <linearGradient id={`${uid}-area`} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="var(--chart-area-top)" />
        <stop offset="100%" stopColor="transparent" />
      </linearGradient>
      {Array.from({ length: segmentCount }, (_, i) => {
        const { from, to } = chartHoverSegmentStops(i);
        return (
          <linearGradient key={i} id={`${uid}-seg-${i}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={from} />
            <stop offset="100%" stopColor={to} />
          </linearGradient>
        );
      })}
      <filter id={`${uid}-glow`} x="-80%" y="-80%" width="260%" height="260%">
        <feGaussianBlur stdDeviation="3.5" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </defs>
  );
}

export function useChartUid() {
  return useId().replace(/:/g, "");
}

export function ChartYGrid({
  layout,
  minY,
  maxY,
  tickCount = 5,
}: {
  layout: ChartLayout;
  minY: number;
  maxY: number;
  tickCount?: number;
}) {
  const ticks = Array.from({ length: tickCount }, (_, i) => minY + ((maxY - minY) * i) / (tickCount - 1));

  return (
    <>
      {ticks.map((t, i) => {
        const y = chartYForValue(t, minY, maxY, layout);
        return (
          <g key={i}>
            <line
              x1={layout.padLeft}
              x2={layout.width - layout.padRight}
              y1={y}
              y2={y}
              stroke={CHART_GRID}
            />
            <text
              x={layout.padLeft - 10}
              y={y}
              textAnchor="end"
              dominantBaseline="middle"
              fontSize={11}
              fontFamily="ui-monospace, monospace"
              fill={CHART_TICK}
            >
              {formatChartTick(t)}
            </text>
          </g>
        );
      })}
      <line
        x1={layout.padLeft}
        x2={layout.width - layout.padRight}
        y1={layout.height - layout.padBottom}
        y2={layout.height - layout.padBottom}
        stroke={chartInk(0.14)}
      />
    </>
  );
}

export function ChartXLabels({
  layout,
  labels,
  activeIndex,
}: {
  layout: ChartLayout;
  labels: string[];
  activeIndex?: number | null;
}) {
  const { innerW } = chartInner(layout);
  return (
    <>
      {labels.map((lbl, i) => {
        const active = activeIndex === i;
        return (
          <text
            key={`${lbl}-${i}`}
            x={layout.padLeft + (i / Math.max(labels.length - 1, 1)) * innerW}
            y={layout.height - 10}
            textAnchor={i === 0 ? "start" : i === labels.length - 1 ? "end" : "middle"}
            fontSize={11}
            fontFamily="ui-monospace, monospace"
            fontWeight={active ? 600 : 400}
            fill={active ? CHART_ACCENT : CHART_TICK}
            letterSpacing={active ? "0.12em" : "0.06em"}
          >
            {lbl.toUpperCase()}
          </text>
        );
      })}
    </>
  );
}

/** Full-height vertical curtain behind the hovered column (reference-style). */
export function ChartHighlightCurtain({
  layout,
  index,
  count,
  mode = "bar",
}: {
  layout: ChartLayout;
  index: number;
  count: number;
  mode?: "bar" | "line";
}) {
  const { innerH, innerW } = chartInner(layout);

  if (mode === "bar") {
    const { x, barWidth } = chartBarSlot(index, count, layout);
    return (
      <rect
        x={x - barWidth * 0.18}
        y={layout.padTop}
        width={barWidth * 1.36}
        height={innerH}
        fill={CHART_CURTAIN}
        rx={6}
        pointerEvents="none"
      />
    );
  }

  const x = chartXForIndex(index, count, layout);
  const bandW = (innerW / Math.max(count, 1)) * 1.35;
  return (
    <rect
      x={x - bandW / 2}
      y={layout.padTop}
      width={bandW}
      height={innerH}
      fill={CHART_CURTAIN}
      rx={6}
      pointerEvents="none"
    />
  );
}

export function ChartTooltip({
  x,
  y,
  visible,
  children,
}: {
  x: number;
  y: number;
  visible: boolean;
  children: ReactNode;
}) {
  if (!visible) return null;
  return (
    <div
      className={cn(
        "pointer-events-none absolute z-20 min-w-[7rem] -translate-x-1/2 -translate-y-full",
        "rounded-lg border border-foreground/12 bg-popover/95 px-3 py-2.5 text-popover-foreground shadow-[0_8px_32px_rgba(0,0,0,0.18)] backdrop-blur-md dark:bg-[#0a0c0c]/97 dark:shadow-[0_8px_32px_rgba(0,0,0,0.5)]"
      )}
      style={{ left: x, top: y - 12 }}
    >
      {children}
    </div>
  );
}

export function ChartTooltipRow({
  label,
  value,
  color,
}: {
  label: string;
  value: string | number;
  color?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 text-[12px]">
      <span className="inline-flex items-center gap-1.5 text-foreground/78">
        {color && (
          <span
            className="inline-block h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: color }}
          />
        )}
        {label}
      </span>
      <span className="font-mono tabular-nums text-foreground">{value}</span>
    </div>
  );
}

/** Glowing anchor dot + inline value (reference line-chart hover). */
export function ChartGlowPoint({
  cx,
  cy,
  value,
  glowId,
  showBadge = true,
}: {
  cx: number;
  cy: number;
  value?: number | string;
  glowId: string;
  showBadge?: boolean;
}) {
  return (
    <g pointerEvents="none">
      <circle cx={cx} cy={cy} r={10} fill="hsla(188, 60%, 68%, 0.2)" filter={`url(#${glowId}-glow)`} />
      <circle cx={cx} cy={cy} r={4.5} fill="#fff" stroke={CHART_ACCENT} strokeWidth={1.5} />
      {showBadge && value !== undefined && (
        <text
          x={cx}
          y={cy + 20}
          textAnchor="middle"
          fontSize={11}
          fontFamily="ui-monospace, monospace"
          fontWeight={600}
          fill="#fff"
        >
          {typeof value === "number" && value > 0 ? `+${value}` : value}
        </text>
      )}
    </g>
  );
}

export function ChartPoint({
  cx,
  cy,
  color,
  active = false,
}: {
  cx: number;
  cy: number;
  color: string;
  active?: boolean;
}) {
  if (active) return null;
  return (
    <circle cx={cx} cy={cy} r={2} fill={color} opacity={0.35} pointerEvents="none" />
  );
}
