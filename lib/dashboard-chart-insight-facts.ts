import type { DailyActivityStacks } from "./dashboard-charts";
import type { WindowMetricSnapshot } from "./dashboard-charts";
import type { ForecastResult } from "./forecast";
import type { IndicatorType } from "./types";
import type { ChartInsightPayload } from "./dashboard-chart-insight-types";

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function seriesTrend(series: number[]): "rising" | "falling" | "steady" {
  if (series.length < 2) return "steady";
  const mid = Math.ceil(series.length / 2);
  const first = series.slice(0, mid);
  const second = series.slice(mid);
  const avg = (arr: number[]) => arr.reduce((s, v) => s + v, 0) / Math.max(arr.length, 1);
  const a = avg(first);
  const b = avg(second);
  if (b > a * 1.12) return "rising";
  if (b < a * 0.88) return "falling";
  return "steady";
}

function peakDayLabel(index: number, count: number): string {
  const daysAgo = count - 1 - index;
  if (daysAgo === 0) return "today";
  if (daysAgo === 1) return "yesterday";
  return `${daysAgo} days ago`;
}

export function dailyVolumeInsightPayload(
  series: number[],
  label: string,
  windowDays: number
): ChartInsightPayload {
  const total = series.reduce((s, v) => s + v, 0);
  const max = Math.max(...series, 0);
  const maxIdx = max > 0 ? series.indexOf(max) : 0;
  return {
    kind: "daily_volume",
    label,
    windowDays,
    facts: {
      total,
      dailyAverage: round1(total / Math.max(series.length, 1)),
      peakCount: max,
      peakDay: peakDayLabel(maxIdx, series.length),
      trend: seriesTrend(series),
      series,
    },
  };
}

export function stackedActivityInsightPayload(
  data: DailyActivityStacks,
  label: string
): ChartInsightPayload {
  const { windowDays, segments } = data;
  const dailyTotals = Array.from({ length: windowDays }, (_, day) =>
    segments.reduce((s, seg) => s + (seg.values[day] ?? 0), 0)
  );
  const segmentTotals = segments
    .map((seg) => ({
      id: seg.id,
      label: seg.label,
      total: seg.values.reduce((s, v) => s + v, 0),
    }))
    .sort((a, b) => b.total - a.total);
  const top = segmentTotals[0];
  const total = dailyTotals.reduce((s, v) => s + v, 0);
  return {
    kind: "stacked_activity",
    label,
    windowDays,
    facts: {
      total,
      dailyAverage: round1(total / Math.max(windowDays, 1)),
      trend: seriesTrend(dailyTotals),
      topActivityClass: top?.label ?? null,
      topActivitySharePct: top && total > 0 ? Math.round((top.total / total) * 100) : 0,
      activityClasses: segmentTotals.slice(0, 5),
    },
  };
}

export function multiMetricInsightPayload(
  series: Array<{ id: string; label: string; values: number[] }>,
  label: string,
  windowDays: number
): ChartInsightPayload {
  const metrics = series.map((s) => {
    const total = s.values.reduce((a, v) => a + v, 0);
    return {
      id: s.id,
      label: s.label,
      total,
      trend: seriesTrend(s.values),
      latest: s.values[s.values.length - 1] ?? 0,
    };
  });
  const leader = [...metrics].sort((a, b) => b.total - a.total)[0];
  return {
    kind: "multi_metric",
    label,
    windowDays,
    facts: { metrics, leadingMetric: leader?.label ?? null },
  };
}

export function periodDeltaInsightPayload(
  snapshots: WindowMetricSnapshot[],
  label: string,
  windowDays: number
): ChartInsightPayload {
  const rows = snapshots.map((s) => ({
    label: s.label,
    current: s.current,
    prior: s.prior,
    delta: s.delta,
    deltaPct: s.prior > 0 ? Math.round((s.delta / s.prior) * 100) : null,
  }));
  const biggestGain = [...rows].sort((a, b) => b.delta - a.delta)[0];
  const biggestDrop = [...rows].sort((a, b) => a.delta - b.delta)[0];
  return {
    kind: "period_delta",
    label,
    windowDays,
    facts: { rows, biggestGain, biggestDrop },
  };
}

export function rankedBarInsightPayload(
  rows: Array<{ id: string; label: string; count: number }>,
  label: string,
  windowDays: number
): ChartInsightPayload {
  const total = rows.reduce((s, r) => s + r.count, 0);
  const top = rows[0];
  return {
    kind: "ranked_bar",
    label,
    windowDays,
    facts: {
      total,
      topLabel: top?.label ?? null,
      topCount: top?.count ?? 0,
      topSharePct: top && total > 0 ? Math.round((top.count / total) * 100) : 0,
      rows: rows.slice(0, 5),
    },
  };
}

export function typeMixInsightPayload(
  mix: Record<IndicatorType, number>,
  label: string,
  windowDays: number
): ChartInsightPayload {
  const rows = Object.entries(mix)
    .filter(([, c]) => c > 0)
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => b.count - a.count);
  const total = rows.reduce((s, r) => s + r.count, 0);
  const top = rows[0];
  return {
    kind: "type_mix",
    label,
    windowDays,
    facts: {
      total,
      dominantType: top?.type ?? null,
      dominantSharePct: top && total > 0 ? Math.round((top.count / total) * 100) : 0,
      mix: rows,
    },
  };
}

export function forecastInsightPayload(
  forecast: ForecastResult,
  label: string,
  windowDays: number,
  projectDays: number
): ChartInsightPayload {
  const historical = forecast.points.filter((p) => !p.projected);
  const projected = forecast.points.filter((p) => p.projected);
  const lastObserved = historical[historical.length - 1]?.value ?? 0;
  const lastProjected = projected[projected.length - 1]?.value ?? lastObserved;
  const direction =
    forecast.slope > 0.15 ? "upward" : forecast.slope < -0.15 ? "downward" : "flat";
  return {
    kind: "forecast",
    label,
    windowDays,
    facts: {
      projectDays,
      slopePerDay: round1(forecast.slope),
      direction,
      lastObserved: round1(lastObserved),
      projectedEnd: round1(lastProjected),
      projectedChange: round1(lastProjected - lastObserved),
    },
  };
}

export function dispositionInsightPayload(
  series: Array<{
    blocked: number;
    bypassed: number;
    falsePositive: number;
    noEncounter: number;
  }>,
  windowDays: number
): ChartInsightPayload {
  const totals = series.reduce(
    (acc, d) => ({
      blocked: acc.blocked + d.blocked,
      bypassed: acc.bypassed + d.bypassed,
      falsePositive: acc.falsePositive + d.falsePositive,
      noEncounter: acc.noEncounter + d.noEncounter,
    }),
    { blocked: 0, bypassed: 0, falsePositive: 0, noEncounter: 0 }
  );
  const decided = totals.blocked + totals.bypassed + totals.falsePositive;
  const blockRate =
    totals.blocked + totals.bypassed > 0
      ? Math.round((totals.blocked / (totals.blocked + totals.bypassed)) * 100)
      : 100;
  return {
    kind: "disposition",
    label: "Disposition outcomes",
    windowDays,
    facts: {
      ...totals,
      decided,
      blockRatePct: blockRate,
      bypassTrend: seriesTrend(series.map((d) => d.bypassed)),
    },
  };
}
