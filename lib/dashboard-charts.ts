// Chart-oriented aggregations for dashboard analysis views. Pure helpers —
// indicators in, chart-ready series out.

import { lookupTechnique } from "./mitre";
import type { ActivityClass, Indicator } from "./types";

const DAY_MS = 24 * 3600 * 1000;

export interface DailyStackSegment {
  id: string;
  label: string;
  color: string;
  /** Per-day counts, oldest → newest. Length === windowDays. */
  values: number[];
}

export interface DailyActivityStacks {
  windowDays: number;
  segments: DailyStackSegment[];
}

const ACTIVITY_COLORS: Partial<Record<ActivityClass, string>> = {
  c2: "rgb(248 113 113)",
  phishing_infrastructure: "rgb(251 191 36)",
  credential_harvesting: "rgb(244 114 182)",
  malware_distribution: "rgb(167 139 250)",
  exfiltration: "rgb(52 211 153)",
  scanning: "rgb(125 211 252)",
  exploit_kit: "rgb(251 146 60)",
  lateral_movement: "rgb(196 181 253)",
  unknown: "rgba(214, 216, 216, 0.45)",
};

const FALLBACK_COLORS = [
  "rgb(125 211 252)",
  "rgb(52 211 153)",
  "rgb(251 191 36)",
  "rgb(248 113 113)",
  "rgb(167 139 250)",
  "rgb(244 114 182)",
];

/** Daily stacked counts by activity class for indicators arriving in the window. */
export function computeDailyActivityStacks(
  indicators: Indicator[],
  windowDays: number,
  now: number = Date.now()
): DailyActivityStacks {
  const cutoff = now - windowDays * DAY_MS;
  const inWindow = indicators.filter((i) => new Date(i.createdAt).getTime() >= cutoff);

  const classes = new Set<ActivityClass>();
  for (const i of inWindow) classes.add(i.activityClass);

  const sortedClasses = [...classes].sort((a, b) => a.localeCompare(b));
  const segments: DailyStackSegment[] = sortedClasses.map((cls, idx) => ({
    id: cls,
    label: cls.replace(/_/g, " "),
    color: ACTIVITY_COLORS[cls] ?? FALLBACK_COLORS[idx % FALLBACK_COLORS.length]!,
    values: Array.from({ length: windowDays }, () => 0),
  }));

  const segByClass = new Map(segments.map((s) => [s.id, s]));
  for (const i of inWindow) {
    const seg = segByClass.get(i.activityClass);
    if (!seg) continue;
    const daysAgo = Math.floor((now - new Date(i.createdAt).getTime()) / DAY_MS);
    if (daysAgo < 0 || daysAgo >= windowDays) continue;
    seg.values[windowDays - 1 - daysAgo]! += 1;
  }

  return {
    windowDays,
    segments: segments.filter((s) => s.values.some((v) => v > 0)),
  };
}

export interface MetricSeries {
  id: string;
  label: string;
  color: string;
  values: number[];
}

export interface WindowMetricSnapshot {
  label: string;
  current: number;
  prior: number;
  delta: number;
}

/** Headline metrics with current vs prior-window comparison for delta charts. */
export function metricSnapshotsFromOverview(overview: {
  newCount: { value: number; deltaVsPrior: number };
  internallyObserved: { value: number; deltaVsPrior: number };
  attributed: { value: number; deltaVsPrior: number };
  techniqueTagged: { value: number; deltaVsPrior: number };
}): WindowMetricSnapshot[] {
  const row = (
    label: string,
    metric: { value: number; deltaVsPrior: number }
  ): WindowMetricSnapshot => ({
    label,
    current: metric.value,
    prior: metric.value - metric.deltaVsPrior,
    delta: metric.deltaVsPrior,
  });
  return [
    row("New indicators", overview.newCount),
    row("Internally observed", overview.internallyObserved),
    row("Attributed to actor", overview.attributed),
    row("ATT&CK tagged", overview.techniqueTagged),
  ];
}

/** Roll technique ids from window arrivals into tactic counts for charts. */
export function tacticCountsFromIndicators(
  indicators: Indicator[],
  windowDays: number,
  now: number = Date.now()
): Array<{ id: string; label: string; count: number }> {
  const cutoff = now - windowDays * DAY_MS;
  const counts = new Map<string, number>();
  for (const i of indicators) {
    if (new Date(i.createdAt).getTime() < cutoff) continue;
    for (const t of i.mitreTechniques ?? []) {
      const tactic = lookupTechnique(t).tactic;
      counts.set(tactic, (counts.get(tactic) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id, count]) => ({ id, label: id.replace(/_/g, " "), count }));
}
