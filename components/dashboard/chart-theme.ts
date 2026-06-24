/** Dashboard chart palette — muted at rest, brand cyan + soft spectrum on focus. */

const INK = "214, 216, 216";

export function chartInk(alpha: number): string {
  return `rgba(${INK}, ${alpha})`;
}

export const CHART_ACCENT = "hsl(188, 60%, 68%)";
export const CHART_ACCENT_DEEP = "hsl(198, 55%, 52%)";
export const CHART_ACCENT_FILL = "hsla(188, 60%, 68%, 0.12)";
export const CHART_ACCENT_SOFT = "hsla(188, 60%, 68%, 0.45)";

export const CHART_GRID = chartInk(0.09);
export const CHART_AXIS = chartInk(0.2);
export const CHART_TICK = chartInk(0.62);
export const CHART_LABEL = chartInk(0.78);
export const CHART_BAR_REST = chartInk(0.14);
export const CHART_CURTAIN = chartInk(0.07);

/** Primary series gets accent; additional series step down through ink. */
export function chartSeriesColor(index: number): string {
  const ramp = [CHART_ACCENT, chartInk(0.5), chartInk(0.34), chartInk(0.24), chartInk(0.18)];
  return ramp[index] ?? chartInk(0.16);
}

/** Stacked segments — monochrome ramp; optional accent index (e.g. C2). */
export function chartStackColor(index: number, total: number, accentIndex?: number): string {
  if (index === accentIndex) return CHART_ACCENT;
  const t = index / Math.max(total - 1, 1);
  return chartInk(0.18 + t * 0.45);
}

/** Vibrant gradient stops for hovered stacked / grouped bars (reference-style focus). */
export function chartHoverSegmentStops(index: number): { from: string; to: string } {
  const hues = [188, 258, 168, 205, 42, 312, 225, 135];
  const h = hues[index % hues.length]!;
  return {
    from: `hsl(${h}, 58%, 64%)`,
    to: `hsl(${h}, 62%, 46%)`,
  };
}

/** Semantic disposition colors — restrained, only where meaning matters. */
export const CHART_DISPOSITION = {
  blocked: CHART_ACCENT,
  bypassed: "hsla(45, 90%, 58%, 0.8)",
  falsePositive: chartInk(0.38),
  noEncounter: chartInk(0.12),
} as const;
