/**
 * Indicator Insights — pure aggregations for the Insights tab charts/KPIs.
 * No store reads; callers pass evidence, dispositions, and derived timelines.
 */

import type { MetricSeries } from "@/lib/dashboard-charts";
import type { IndicatorEnvironmentSeen } from "@/lib/indicator-observations";
import type { Disposition, DispositionOutcome, Evidence, Verdict } from "@/lib/types";
import type { ExportColumn } from "@/lib/export";

const DAY_MS = 24 * 3600 * 1000;
export const INSIGHTS_WINDOW_DAYS = 60;

/** Matches dashboard DispositionOutcomesChart day buckets. */
export interface InsightsDayOutcome {
  blocked: number;
  bypassed: number;
  falsePositive: number;
  noEncounter: number;
}

export interface InsightsRankedRow {
  id: string;
  label: string;
  count: number;
}

export interface IndicatorInsightsKpis {
  score: number;
  completenessPct: number;
  totalObservations: number;
  lastSeenAt?: string;
  firstSeenAt?: string;
  inEnvironment: boolean;
  /** Peak UTC hour 0–23, or null when no timestamps. */
  peakHourUtc: number | null;
  /** Peak weekday id (mon…sun), or null when no timestamps. */
  peakWeekdayId: string | null;
  peakWeekdayLabel: string | null;
  actionTimestampCount: number;
}

export interface IndicatorInsightsMetrics {
  windowDays: number;
  kpis: IndicatorInsightsKpis;
  observationSeries: MetricSeries[];
  dispositionDaily: InsightsDayOutcome[];
  dispositionTotals: InsightsRankedRow[];
  /** Counts per UTC hour 0–23. */
  hourOfDayUtc: number[];
  /** Mon→Sun rows for RankedBarChart. */
  dayOfWeekRows: InsightsRankedRow[];
  /** True when there is anything meaningful to chart. */
  hasSignal: boolean;
}

const WEEKDAY_ORDER = [
  { id: "mon", label: "Monday", jsDay: 1 },
  { id: "tue", label: "Tuesday", jsDay: 2 },
  { id: "wed", label: "Wednesday", jsDay: 3 },
  { id: "thu", label: "Thursday", jsDay: 4 },
  { id: "fri", label: "Friday", jsDay: 5 },
  { id: "sat", label: "Saturday", jsDay: 6 },
  { id: "sun", label: "Sunday", jsDay: 0 },
] as const;

function emptyDayOutcomes(days: number): InsightsDayOutcome[] {
  return Array.from({ length: days }, () => ({
    blocked: 0,
    bypassed: 0,
    falsePositive: 0,
    noEncounter: 0,
  }));
}

function dispositionTimestamp(d: Disposition): number {
  const raw = d.lastEncounterAt ?? d.deployedAt;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : NaN;
}

function bumpDayOutcome(day: InsightsDayOutcome, outcome: DispositionOutcome): void {
  if (outcome === "blocked") day.blocked += 1;
  else if (outcome === "bypassed") day.bypassed += 1;
  else if (outcome === "false_positive") day.falsePositive += 1;
  else if (outcome === "no_encounter") day.noEncounter += 1;
}

/** Per-day disposition outcomes over the trailing window (oldest → newest). */
export function computeDispositionDailySeries(
  dispositions: Disposition[],
  windowDays: number = INSIGHTS_WINDOW_DAYS,
  now: number = Date.now()
): InsightsDayOutcome[] {
  const buckets = emptyDayOutcomes(windowDays);
  for (const d of dispositions) {
    const t = dispositionTimestamp(d);
    if (!Number.isFinite(t)) continue;
    const daysAgo = Math.floor((now - t) / DAY_MS);
    if (daysAgo < 0 || daysAgo >= windowDays) continue;
    bumpDayOutcome(buckets[windowDays - 1 - daysAgo]!, d.outcome);
  }
  return buckets;
}

/** Aggregate disposition outcome counts (all time for this indicator slice). */
export function computeDispositionTotals(dispositions: Disposition[]): InsightsRankedRow[] {
  const counts: Record<string, number> = {
    blocked: 0,
    bypassed: 0,
    false_positive: 0,
    no_encounter: 0,
    pending: 0,
  };
  for (const d of dispositions) {
    counts[d.outcome] = (counts[d.outcome] ?? 0) + 1;
  }
  const labels: Record<string, string> = {
    blocked: "Blocked",
    bypassed: "Bypassed",
    false_positive: "False positive",
    no_encounter: "No encounter",
    pending: "Pending",
  };
  return (Object.keys(counts) as DispositionOutcome[])
    .map((id) => ({
      id,
      label: labels[id] ?? id,
      count: counts[id] ?? 0,
    }))
    .filter((row) => row.count > 0)
    .sort((a, b) => b.count - a.count);
}

/** Collect observation / encounter timestamps for time-of-action patterns (UTC). */
export function collectActionTimestamps(
  indicatorId: string,
  evidence: Evidence[],
  dispositions: Disposition[]
): number[] {
  const timestamps: number[] = [];
  for (const ev of evidence) {
    if (ev.subjectKind !== "indicator") continue;
    if (ev.subjectId !== indicatorId) continue;
    const t = Date.parse(ev.observedAt);
    if (Number.isFinite(t)) timestamps.push(t);
  }
  for (const d of dispositions) {
    if (d.indicatorId !== indicatorId) continue;
    const t = dispositionTimestamp(d);
    if (Number.isFinite(t)) timestamps.push(t);
  }
  return timestamps;
}

/** Counts per UTC hour (length 24). */
export function computeHourOfDayUtcHistogram(timestamps: number[]): number[] {
  const hours = Array.from({ length: 24 }, () => 0);
  for (const t of timestamps) {
    hours[new Date(t).getUTCHours()]! += 1;
  }
  return hours;
}

/** Monday→Sunday ranked rows from UTC timestamps. */
export function computeDayOfWeekRows(timestamps: number[]): InsightsRankedRow[] {
  const byJsDay = Array.from({ length: 7 }, () => 0);
  for (const t of timestamps) {
    byJsDay[new Date(t).getUTCDay()]! += 1;
  }
  return WEEKDAY_ORDER.map((day) => ({
    id: day.id,
    label: day.label,
    count: byJsDay[day.jsDay] ?? 0,
  }));
}

function peakIndex(values: number[]): number | null {
  let best = -1;
  let bestVal = 0;
  for (let i = 0; i < values.length; i++) {
    const v = values[i] ?? 0;
    if (v > bestVal) {
      bestVal = v;
      best = i;
    }
  }
  return bestVal > 0 ? best : null;
}

export function formatHourUtcLabel(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00 UTC`;
}

export function buildIndicatorInsightsMetrics(input: {
  indicatorId: string;
  evidence: Evidence[];
  dispositions: Disposition[];
  observationTimeline: number[];
  environmentSeen: IndicatorEnvironmentSeen;
  verdict: Pick<Verdict, "score" | "completeness">;
  totalObservations: number;
  now?: number;
  windowDays?: number;
}): IndicatorInsightsMetrics {
  const now = input.now ?? Date.now();
  const windowDays = input.windowDays ?? INSIGHTS_WINDOW_DAYS;

  const dispositionDaily = computeDispositionDailySeries(
    input.dispositions,
    windowDays,
    now
  );
  const dispositionTotals = computeDispositionTotals(input.dispositions);
  const actionTimestamps = collectActionTimestamps(
    input.indicatorId,
    input.evidence,
    input.dispositions
  );
  const hourOfDayUtc = computeHourOfDayUtcHistogram(actionTimestamps);
  const dayOfWeekRows = computeDayOfWeekRows(actionTimestamps);
  const peakHourUtc = peakIndex(hourOfDayUtc);
  const peakWeekdayIdx = peakIndex(dayOfWeekRows.map((r) => r.count));
  const peakWeekday =
    peakWeekdayIdx !== null ? dayOfWeekRows[peakWeekdayIdx] ?? null : null;

  const observationValues =
    input.observationTimeline.length === windowDays
      ? input.observationTimeline
      : padOrTrimTimeline(input.observationTimeline, windowDays);

  const hasSignal =
    input.totalObservations > 0 ||
    input.evidence.some(
      (e) => e.subjectKind === "indicator" && e.subjectId === input.indicatorId
    ) ||
    input.dispositions.length > 0 ||
    input.environmentSeen.inEnvironment;

  return {
    windowDays,
    kpis: {
      score: input.verdict.score,
      completenessPct: Math.round(input.verdict.completeness * 100),
      totalObservations: input.totalObservations,
      lastSeenAt: input.environmentSeen.lastSeenAt,
      firstSeenAt: input.environmentSeen.firstSeenAt,
      inEnvironment: input.environmentSeen.inEnvironment,
      peakHourUtc,
      peakWeekdayId: peakWeekday?.id ?? null,
      peakWeekdayLabel: peakWeekday?.label ?? null,
      actionTimestampCount: actionTimestamps.length,
    },
    observationSeries: [
      {
        id: "observations",
        label: "Observations",
        color: "hsl(188,62%,55%)",
        values: observationValues,
      },
    ],
    dispositionDaily,
    dispositionTotals,
    hourOfDayUtc,
    dayOfWeekRows,
    hasSignal,
  };
}

function padOrTrimTimeline(values: number[], windowDays: number): number[] {
  if (values.length === windowDays) return values;
  if (values.length > windowDays) return values.slice(values.length - windowDays);
  return [...Array.from({ length: windowDays - values.length }, () => 0), ...values];
}

/** Flat export row for Insights charts (CSV / Excel). */
export interface IndicatorInsightsExportRow {
  series: string;
  dayOffset: string;
  label: string;
  value: number;
}

export type IndicatorInsightsExportMetric =
  | "all"
  | "kpi"
  | "observation_volume"
  | "disposition_daily"
  | "disposition_totals"
  | "hour_of_day_utc"
  | "day_of_week_utc";

export const INDICATOR_INSIGHTS_EXPORT_METRIC_LABELS: Record<
  Exclude<IndicatorInsightsExportMetric, "all">,
  string
> = {
  kpi: "Snapshot KPIs",
  observation_volume: "Observation volume",
  disposition_daily: "Disposition daily",
  disposition_totals: "Disposition outcomes",
  hour_of_day_utc: "Hour of day",
  day_of_week_utc: "Day of week",
};

export const INDICATOR_INSIGHTS_EXPORT_COLUMNS: ExportColumn<IndicatorInsightsExportRow>[] = [
  { key: "series", label: "Series", value: (r) => r.series },
  { key: "dayOffset", label: "Bucket", value: (r) => r.dayOffset },
  { key: "label", label: "Label", value: (r) => r.label },
  { key: "value", label: "Value", value: (r) => r.value },
];

function dayOffsetLabel(index: number, windowDays: number): string {
  const daysAgo = windowDays - 1 - index;
  if (daysAgo === 0) return "today";
  if (daysAgo === 1) return "1d_ago";
  return `${daysAgo}d_ago`;
}

export function buildIndicatorInsightsExportRows(
  metrics: IndicatorInsightsMetrics,
  options?: {
    metric?: IndicatorInsightsExportMetric;
    /** When exporting observation_volume, slice to this trailing window. */
    observationWindowDays?: number;
  }
): IndicatorInsightsExportRow[] {
  const metric = options?.metric ?? "all";
  const { windowDays, kpis } = metrics;
  const observationWindow =
    options?.observationWindowDays && options.observationWindowDays > 0
      ? Math.min(options.observationWindowDays, windowDays)
      : windowDays;

  const rows: IndicatorInsightsExportRow[] = [];
  const include = (series: Exclude<IndicatorInsightsExportMetric, "all">) =>
    metric === "all" || metric === series;

  if (include("kpi")) {
    rows.push(
      { series: "kpi", dayOffset: "current", label: "score", value: kpis.score },
      {
        series: "kpi",
        dayOffset: "current",
        label: "completeness_pct",
        value: kpis.completenessPct,
      },
      {
        series: "kpi",
        dayOffset: "current",
        label: "total_observations",
        value: kpis.totalObservations,
      },
      {
        series: "kpi",
        dayOffset: "current",
        label: "in_environment",
        value: kpis.inEnvironment ? 1 : 0,
      },
      {
        series: "kpi",
        dayOffset: "current",
        label: "peak_hour_utc",
        value: kpis.peakHourUtc ?? -1,
      },
      {
        series: "kpi",
        dayOffset: "current",
        label: "action_timestamp_count",
        value: kpis.actionTimestampCount,
      }
    );
  }

  if (include("observation_volume")) {
    const full = metrics.observationSeries[0]?.values ?? [];
    const obs =
      full.length <= observationWindow
        ? full
        : full.slice(full.length - observationWindow);
    for (let i = 0; i < obs.length; i++) {
      rows.push({
        series: "observation_volume",
        dayOffset: dayOffsetLabel(i, observationWindow),
        label: "count",
        value: obs[i] ?? 0,
      });
    }
  }

  if (include("disposition_daily")) {
    for (let i = 0; i < metrics.dispositionDaily.length; i++) {
      const day = metrics.dispositionDaily[i]!;
      const offset = dayOffsetLabel(i, windowDays);
      rows.push(
        {
          series: "disposition_daily",
          dayOffset: offset,
          label: "blocked",
          value: day.blocked,
        },
        {
          series: "disposition_daily",
          dayOffset: offset,
          label: "bypassed",
          value: day.bypassed,
        },
        {
          series: "disposition_daily",
          dayOffset: offset,
          label: "false_positive",
          value: day.falsePositive,
        },
        {
          series: "disposition_daily",
          dayOffset: offset,
          label: "no_encounter",
          value: day.noEncounter,
        }
      );
    }
  }

  if (include("disposition_totals")) {
    for (const row of metrics.dispositionTotals) {
      rows.push({
        series: "disposition_totals",
        dayOffset: "all",
        label: row.id,
        value: row.count,
      });
    }
  }

  if (include("hour_of_day_utc")) {
    for (let hour = 0; hour < metrics.hourOfDayUtc.length; hour++) {
      rows.push({
        series: "hour_of_day_utc",
        dayOffset: String(hour).padStart(2, "0"),
        label: formatHourUtcLabel(hour),
        value: metrics.hourOfDayUtc[hour] ?? 0,
      });
    }
  }

  if (include("day_of_week_utc")) {
    for (const row of metrics.dayOfWeekRows) {
      rows.push({
        series: "day_of_week_utc",
        dayOffset: row.id,
        label: row.label,
        value: row.count,
      });
    }
  }

  return rows;
}
