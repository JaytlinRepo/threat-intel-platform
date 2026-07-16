/** Dashboard chart palette — muted at rest, brand cyan + soft spectrum on focus.
 *  Ink / accent resolve from CSS vars on `html` so light and dark stay readable.
 */

export function chartInk(alpha: number): string {
  return `rgba(var(--chart-ink), ${alpha})`;
}

export const CHART_ACCENT = "var(--chart-accent)";
export const CHART_ACCENT_DEEP = "var(--chart-accent-deep)";
export const CHART_ACCENT_FILL = "var(--chart-accent-fill)";
export const CHART_ACCENT_SOFT = "var(--chart-accent-soft)";

/** Grid / axis / ticks — slightly stronger than the old dark-only wash. */
export const CHART_GRID = chartInk(0.14);
export const CHART_AXIS = chartInk(0.32);
export const CHART_TICK = chartInk(0.72);
export const CHART_LABEL = chartInk(0.82);
export const CHART_BAR_REST = chartInk(0.2);
export const CHART_CURTAIN = chartInk(0.08);

/** Primary series gets accent; additional series step down through ink. */
export function chartSeriesColor(index: number): string {
  const ramp = [CHART_ACCENT, chartInk(0.62), chartInk(0.48), chartInk(0.36), chartInk(0.26)];
  return ramp[index] ?? chartInk(0.22);
}

/** Stacked segments — monochrome ramp; optional accent index (e.g. C2). */
export function chartStackColor(index: number, total: number, accentIndex?: number): string {
  if (index === accentIndex) return CHART_ACCENT;
  const t = index / Math.max(total - 1, 1);
  return chartInk(0.22 + t * 0.48);
}

/** Vibrant gradient stops for hovered stacked / grouped bars (reference-style focus). */
export function chartHoverSegmentStops(index: number): { from: string; to: string } {
  const hues = [188, 258, 168, 205, 42, 312, 225, 135];
  const h = hues[index % hues.length]!;
  return {
    from: `hsl(${h}, 58%, var(--chart-hover-from-l))`,
    to: `hsl(${h}, 62%, var(--chart-hover-to-l))`,
  };
}

/** Semantic disposition colors — restrained, only where meaning matters. */
export const CHART_DISPOSITION = {
  blocked: CHART_ACCENT,
  bypassed: "var(--chart-bypassed)",
  falsePositive: chartInk(0.45),
  noEncounter: chartInk(0.16),
} as const;
