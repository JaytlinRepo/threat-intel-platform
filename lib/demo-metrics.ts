// Derived dashboard metrics from seeded store data — replaces hardcoded MOCK_*
// constants so demo surfaces reflect the same entities customers see after sync.

import type { Disposition, Indicator, PlatformEvent, Verdict } from "./types";
import { bucketFromScore, SCORE_FLOOR_CRITICAL, SCORE_MAX } from "./scoring";

const DAY_MS = 86_400_000;

export function countSourceReliabilityChanges(
  events: PlatformEvent[],
  windowDays = 7,
  now = Date.now()
): number {
  const cutoff = now - windowDays * DAY_MS;
  const changed = new Set<string>();
  for (const event of events) {
    if (event.kind !== "source.reliability_changed") continue;
    if (new Date(event.at).getTime() < cutoff) continue;
    changed.add(event.payload.sourceId);
  }
  return changed.size;
}

export interface ModelCalibration {
  bucket: string;
  blockRate: number;
  target: number;
  sampleSize: number;
}

/** Closed-loop calibration from disposition events (verdict score at deploy time). */
export function computeModelCalibrationFromEvents(
  events: PlatformEvent[],
  minScore = SCORE_FLOOR_CRITICAL,
  windowDays = 30,
  now = Date.now()
): ModelCalibration {
  const cutoff = now - windowDays * DAY_MS;
  const disposed: { outcome: string }[] = [];
  for (const event of events) {
    if (event.kind !== "disposition.received") continue;
    if (new Date(event.at).getTime() < cutoff) continue;
    const score = event.payload.verdictScoreAtTime ?? 0;
    if (score < minScore) continue;
    disposed.push({ outcome: event.payload.outcome });
  }
  if (disposed.length === 0) {
    return { bucket: `${minScore}+`, blockRate: 0, target: minScore / SCORE_MAX, sampleSize: 0 };
  }
  const blocked = disposed.filter((d) => d.outcome === "blocked").length;
  return {
    bucket: `${minScore}+`,
    blockRate: blocked / disposed.length,
    target: minScore / SCORE_MAX,
    sampleSize: disposed.length,
  };
}

export interface RankedIndicator {
  i: Indicator;
  verdict: Verdict;
}

/** Seven-day sparkline counts from indicator inventory + verdicts (oldest → newest). */
export function computeTriageTrendSeries(
  ranked: RankedIndicator[],
  days = 7,
  now = Date.now()
): Record<"critical" | "high" | "internal" | "scanner" | "muted", number[]> {
  const keys = ["critical", "high", "internal", "scanner", "muted"] as const;
  const series: Record<(typeof keys)[number], number[]> = {
    critical: [],
    high: [],
    internal: [],
    scanner: [],
    muted: [],
  };

  for (let d = days - 1; d >= 0; d--) {
    const asOf = now - d * DAY_MS;
    const live = ranked.filter((r) => new Date(r.i.createdAt).getTime() <= asOf);
    series.critical.push(
      live.filter((r) => bucketFromScore(r.verdict.score) === "critical").length
    );
    series.high.push(live.filter((r) => bucketFromScore(r.verdict.score) === "high").length);
    series.internal.push(live.filter((r) => r.i.internalObservation).length);
    series.scanner.push(live.filter((r) => r.i.isMassScanner).length);
    series.muted.push(live.filter((r) => r.verdict.flaggedLowConfidence).length);
  }

  return series;
}

export function countFalsePositivesInWindow(
  dispositions: Disposition[],
  windowDays = 30,
  now = Date.now()
): number {
  const cutoff = now - windowDays * DAY_MS;
  return dispositions.filter(
    (d) => d.outcome === "false_positive" && new Date(d.deployedAt).getTime() >= cutoff
  ).length;
}
