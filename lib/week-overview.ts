// Window-scoped indicator overview — describes the indicator population over
// a configurable window (7 days for Patterns, 30 / 90 for Trends). Same
// helper feeds every indicator-first dashboard surface; window is the only
// thing that varies.
//
// Replaces the workflow-flavoured Submitted/Promoted/Bypassed tiles that
// were measuring system state instead of the indicator surface.
//
// Operates on tenant-scoped inputs. Counts characterise the indicator
// population (what arrived, how many were attributed, what techniques showed
// up); the helper never reaches across tenants — caller passes only the
// tenant's slice.
//
// Pure aggregation. No store reads, no side effects.

import { groupTechniquesByTactic, lookupTechnique } from "./mitre";
import { computeVerdict } from "./scoring";
import type {
  ActivityClass,
  Evidence,
  Indicator,
  IndicatorType,
  Source,
  ThreatGroup,
  Verdict,
} from "./types";

const DAY_MS = 24 * 3600 * 1000;
const TOP_N = 5;

export interface WindowMetric {
  value: number;
  /** Per-day series across the window, oldest → newest. Length === windowDays. */
  series: number[];
  /** Net change vs the prior equal-length window. Positive = more this window. */
  deltaVsPrior: number;
}

/** @deprecated Use WindowMetric. Kept for callers that still import the old name. */
export type WeeklyMetric = WindowMetric;

export interface RankedRow {
  /** Stable id for the row (group id, technique id, activity class). */
  id: string;
  /** Display label. */
  label: string;
  /** Count this week. */
  count: number;
  /** Optional click-through href. */
  href?: string;
}

export interface WindowOverview {
  /** New indicators created in the last `windowDays`. */
  newCount: WindowMetric;
  /** New indicators flagged internalObservation === true. Customer-fed; here
   *  for the analyst's eye, not as a platform KPI. */
  internallyObserved: WindowMetric;
  /** New indicators attributed to at least one threat group. */
  attributed: WindowMetric;
  /** New indicators carrying at least one MITRE technique tag. */
  techniqueTagged: WindowMetric;
  /** Indicator type mix among arrivals in the window. */
  typeMix: Record<IndicatorType, number>;
  /** Top threat groups by new-indicator count in the window. */
  topGroups: RankedRow[];
  /** Top MITRE techniques by occurrence in the window's arrivals. */
  topTechniques: RankedRow[];
  /** Top activity classes by new-indicator count in the window. */
  topActivities: RankedRow[];
  /** Top MITRE tactics by technique occurrence in the window's arrivals. */
  topTactics: RankedRow[];
}

/** @deprecated Renamed. Use WindowOverview. */
export type WeekOverview = WindowOverview;

export function computeWindowOverview(
  indicators: Indicator[],
  threatGroups: ThreatGroup[],
  windowDays: number,
  now: number = Date.now()
): WindowOverview {
  const cutoff = now - windowDays * DAY_MS;
  const priorCutoff = now - 2 * windowDays * DAY_MS;
  const groupName = new Map(threatGroups.map((g) => [g.id, g.canonicalName]));

  const newThisWeek: Indicator[] = [];
  const newPrior: Indicator[] = [];
  for (const i of indicators) {
    const t = new Date(i.createdAt).getTime();
    if (t >= cutoff) newThisWeek.push(i);
    else if (t >= priorCutoff) newPrior.push(i);
  }

  // Daily sparklines for the four headline metrics. Length === windowDays.
  // Each bucket reflects the indicator population, not workflow events.
  const newSeries = bucketsByDay(
    newThisWeek.map((i) => new Date(i.createdAt).getTime()),
    windowDays,
    now
  );
  const internallyObservedSeries = bucketsByDay(
    newThisWeek
      .filter((i) => i.internalObservation)
      .map((i) => new Date(i.createdAt).getTime()),
    windowDays,
    now
  );
  const attributedSeries = bucketsByDay(
    newThisWeek
      .filter((i) => i.threatGroupIds.length > 0)
      .map((i) => new Date(i.createdAt).getTime()),
    windowDays,
    now
  );
  const techniqueTaggedSeries = bucketsByDay(
    newThisWeek
      .filter((i) => (i.mitreTechniques?.length ?? 0) > 0)
      .map((i) => new Date(i.createdAt).getTime()),
    windowDays,
    now
  );

  const newCount: WindowMetric = {
    value: newThisWeek.length,
    series: newSeries,
    deltaVsPrior: newThisWeek.length - newPrior.length,
  };
  const internallyObserved: WindowMetric = {
    value: newThisWeek.filter((i) => i.internalObservation).length,
    series: internallyObservedSeries,
    deltaVsPrior:
      newThisWeek.filter((i) => i.internalObservation).length -
      newPrior.filter((i) => i.internalObservation).length,
  };
  const attributed: WindowMetric = {
    value: newThisWeek.filter((i) => i.threatGroupIds.length > 0).length,
    series: attributedSeries,
    deltaVsPrior:
      newThisWeek.filter((i) => i.threatGroupIds.length > 0).length -
      newPrior.filter((i) => i.threatGroupIds.length > 0).length,
  };
  const techniqueTagged: WindowMetric = {
    value: newThisWeek.filter((i) => (i.mitreTechniques?.length ?? 0) > 0).length,
    series: techniqueTaggedSeries,
    deltaVsPrior:
      newThisWeek.filter((i) => (i.mitreTechniques?.length ?? 0) > 0).length -
      newPrior.filter((i) => (i.mitreTechniques?.length ?? 0) > 0).length,
  };

  // Type mix among this week's arrivals.
  const typeMix: Record<IndicatorType, number> = {
    ip: 0,
    domain: 0,
    url: 0,
    hash_sha256: 0,
    hash_md5: 0,
    email: 0,
  };
  for (const i of newThisWeek) typeMix[i.type] += 1;

  // Top threat groups — count new indicators per group, descending.
  const groupCounts = new Map<string, number>();
  for (const i of newThisWeek) {
    for (const g of i.threatGroupIds) groupCounts.set(g, (groupCounts.get(g) ?? 0) + 1);
  }
  const topGroups: RankedRow[] = [...groupCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, TOP_N)
    .map(([id, count]) => ({
      id,
      label: groupName.get(id) ?? id,
      count,
      href: `/intelligence/threat-groups/${id}`,
    }));

  // Top techniques — count occurrences across this week's indicators.
  const techniqueCounts = new Map<string, number>();
  for (const i of newThisWeek) {
    for (const t of i.mitreTechniques ?? []) {
      techniqueCounts.set(t, (techniqueCounts.get(t) ?? 0) + 1);
    }
  }
  const topTechniques: RankedRow[] = [...techniqueCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, TOP_N)
    .map(([id, count]) => {
      const ref = lookupTechnique(id);
      return { id, label: `${ref.id} · ${ref.name}`, count };
    });

  // Top activity classes — count new indicators per class, descending.
  const activityCounts = new Map<ActivityClass, number>();
  for (const i of newThisWeek) {
    activityCounts.set(i.activityClass, (activityCounts.get(i.activityClass) ?? 0) + 1);
  }
  const topActivities: RankedRow[] = [...activityCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, TOP_N)
    .map(([id, count]) => ({
      id,
      label: id.replace(/_/g, " "),
      count,
    }));

  const tacticCounts = new Map<string, number>();
  for (const i of newThisWeek) {
    for (const t of i.mitreTechniques ?? []) {
      const tactic = lookupTechnique(t).tactic;
      tacticCounts.set(tactic, (tacticCounts.get(tactic) ?? 0) + 1);
    }
  }
  const topTactics: RankedRow[] = [...tacticCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, TOP_N)
    .map(([id, count]) => ({
      id,
      label: id.replace(/_/g, " "),
      count,
    }));

  // void-import — groupTechniquesByTactic is the canonical grouping helper for
  // richer tactic drill-downs; overview rolls up counts inline.
  void groupTechniquesByTactic;

  return {
    newCount,
    internallyObserved,
    attributed,
    techniqueTagged,
    typeMix,
    topGroups,
    topTechniques,
    topActivities,
    topTactics,
  };
}

function bucketsByDay(timestamps: number[], windowDays: number, now: number): number[] {
  const buckets = Array.from({ length: windowDays }, () => 0);
  for (const t of timestamps) {
    const daysAgo = Math.floor((now - t) / DAY_MS);
    if (daysAgo < 0 || daysAgo >= windowDays) continue;
    buckets[windowDays - 1 - daysAgo] += 1;
  }
  return buckets;
}

/**
 * Convenience wrapper for the 7-day case. Patterns dashboard uses this; new
 * callers should call computeWindowOverview directly with their desired
 * window.
 */
export function computeWeekOverview(
  indicators: Indicator[],
  threatGroups: ThreatGroup[],
  now: number = Date.now()
): WindowOverview {
  return computeWindowOverview(indicators, threatGroups, 7, now);
}

// ─────────────────────────────────────────────────────────────────────────────
// Highest-scoring indicators that arrived in the window. Lets the analyst see
// the specific records driving the population stats — the headline tiles
// answer "how many?", this list answers "which ones in particular?"

export interface ScoredIndicator {
  indicator: Indicator;
  verdict: Verdict;
}

/**
 * Top N indicators that landed within `windowDays`, sorted by verdict score
 * descending. Tenant-scoped by construction — caller passes one tenant's
 * indicator + evidence slice; helper never aggregates across tenants.
 */
export function computeTopScoredInWindow(
  indicators: Indicator[],
  evidence: Evidence[],
  sources: Record<string, Source>,
  windowDays: number,
  topN: number = 5,
  now: number = Date.now()
): ScoredIndicator[] {
  const cutoff = now - windowDays * DAY_MS;
  const inWindow = indicators.filter(
    (i) => new Date(i.createdAt).getTime() >= cutoff
  );

  // Bucket evidence by indicator id once, instead of filtering N times.
  const evidenceById = new Map<string, Evidence[]>();
  for (const ev of evidence) {
    if (ev.subjectKind !== "indicator") continue;
    const list = evidenceById.get(ev.subjectId) ?? [];
    list.push(ev);
    evidenceById.set(ev.subjectId, list);
  }

  return inWindow
    .map((indicator) => ({
      indicator,
      verdict: computeVerdict(indicator, evidenceById.get(indicator.id) ?? [], sources),
    }))
    .sort((a, b) => b.verdict.score - a.verdict.score)
    .slice(0, topN);
}
