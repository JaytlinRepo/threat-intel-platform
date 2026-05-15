// Indicator-activity lens — "what's showing up, what came back, what's
// noisy again." Treats indicators as organisms with observation histories
// rather than rows in a block/bypass table. The Live dashboard uses this
// to surface the things actually worth looking at right now.
//
// Pure aggregation. No store reads, no side effects. Tested by
// tests/indicator-activity.test.ts.

import type { Evidence, Indicator } from "./types";

const DAY_MS = 24 * 3600 * 1000;
const NEW_WINDOW_HOURS = 24;
const RE_EMERGENCE_GAP_DAYS = 30;
const DEPRECATED_SIGNAL_WINDOW_DAYS = 7;
const TIMELINE_DAYS = 60;

export interface ReEmergence {
  indicator: Indicator;
  /** Most recent observation before the long gap. */
  priorObservationAt: string;
  /** The fresh observation that broke the silence. */
  freshObservationAt: string;
  /** Length of the silent gap, in days, between prior and fresh. */
  dormancyDays: number;
}

export interface DeprecatedSignal {
  indicator: Indicator;
  freshObservationAt: string;
}

export interface IndicatorActivity {
  /** Indicators whose `createdAt` is within the trailing 24h. */
  newToday: Indicator[];
  /** Indicators dormant ≥30 days, observed again in the last 24h. Sorted by
   *  dormancy descending — the most surprising re-emergences float to the top. */
  reEmerged: ReEmergence[];
  /** Deprecated indicators with a fresh observation in the last 7 days. */
  deprecatedSignal: DeprecatedSignal[];
}

/**
 * Compute the indicator-activity summary for the dashboard's Live tab.
 * Aggregates over the entire indicator + evidence corpus; the caller is
 * responsible for slicing by tenant if needed.
 */
export function computeIndicatorActivity(
  indicators: Indicator[],
  evidence: Evidence[],
  now: number = Date.now()
): IndicatorActivity {
  // Bucket observations per indicator, sorted ascending — newest last.
  const observationsByIndicator = new Map<string, number[]>();
  for (const ev of evidence) {
    if (ev.subjectKind !== "indicator") continue;
    const t = new Date(ev.observedAt).getTime();
    if (!Number.isFinite(t)) continue;
    const list = observationsByIndicator.get(ev.subjectId) ?? [];
    list.push(t);
    observationsByIndicator.set(ev.subjectId, list);
  }
  for (const list of observationsByIndicator.values()) list.sort((a, b) => a - b);

  const newWindow = now - NEW_WINDOW_HOURS * 3600 * 1000;
  const reEmergenceGap = RE_EMERGENCE_GAP_DAYS * DAY_MS;
  const deprecatedWindow = now - DEPRECATED_SIGNAL_WINDOW_DAYS * DAY_MS;

  const newToday: Indicator[] = [];
  const reEmerged: ReEmergence[] = [];
  const deprecatedSignal: DeprecatedSignal[] = [];

  for (const indicator of indicators) {
    // New today — by creation time.
    if (new Date(indicator.createdAt).getTime() >= newWindow) {
      newToday.push(indicator);
    }

    const observations = observationsByIndicator.get(indicator.id) ?? [];
    if (observations.length < 2) continue;

    const latest = observations[observations.length - 1];
    const previous = observations[observations.length - 2];

    // Re-emergence — fresh observation within the last 24h AND the previous
    // observation was at least 30 days before it. Two distinct observations,
    // a long quiet stretch, then a return.
    if (latest >= newWindow && latest - previous >= reEmergenceGap) {
      reEmerged.push({
        indicator,
        priorObservationAt: new Date(previous).toISOString(),
        freshObservationAt: new Date(latest).toISOString(),
        dormancyDays: Math.floor((latest - previous) / DAY_MS),
      });
    }

    // Deprecated, signal again — current state is deprecated, but observed
    // within the last week. Either the deprecation was premature, or this
    // is a re-deployment of a known-bad indicator.
    if (indicator.state === "deprecated" && latest >= deprecatedWindow) {
      deprecatedSignal.push({
        indicator,
        freshObservationAt: new Date(latest).toISOString(),
      });
    }
  }

  reEmerged.sort((a, b) => b.dormancyDays - a.dormancyDays);
  deprecatedSignal.sort(
    (a, b) =>
      new Date(b.freshObservationAt).getTime() - new Date(a.freshObservationAt).getTime()
  );
  newToday.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  return { newToday, reEmerged, deprecatedSignal };
}

/**
 * Per-day observation count for a single indicator over the trailing 60
 * days, oldest → newest. Drives the indicator detail panel sparkline that
 * reads as "this thing has been pulsing every 3 days" vs "completely quiet
 * since March, then a burst."
 */
export function computeObservationTimeline(
  indicatorId: string,
  evidence: Evidence[],
  now: number = Date.now()
): number[] {
  const buckets = Array.from({ length: TIMELINE_DAYS }, () => 0);
  for (const ev of evidence) {
    if (ev.subjectKind !== "indicator") continue;
    if (ev.subjectId !== indicatorId) continue;
    const t = new Date(ev.observedAt).getTime();
    if (!Number.isFinite(t)) continue;
    const daysAgo = Math.floor((now - t) / DAY_MS);
    if (daysAgo < 0 || daysAgo >= TIMELINE_DAYS) continue;
    buckets[TIMELINE_DAYS - 1 - daysAgo] += 1;
  }
  return buckets;
}

/** Per-type counts — e.g. for "47 new (28 IPs, 12 domains, 7 hashes)" copy. */
export function summarizeByType(indicators: Indicator[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const i of indicators) {
    out[i.type] = (out[i.type] ?? 0) + 1;
  }
  return out;
}
