// Weekly indicator overview — describes the indicators themselves over the
// last 7 days. Replaces the workflow-flavoured Submitted/Promoted/Bypassed
// tiles that were measuring system state instead of the indicator surface.
//
// Operates on tenant-scoped inputs. Counts characterise the indicator
// population (what arrived, how many were attributed, what techniques showed
// up); the helper never reaches across tenants — caller passes only the
// tenant's slice.
//
// Pure aggregation. No store reads, no side effects.

import { groupTechniquesByTactic, lookupTechnique } from "./mitre";
import type {
  ActivityClass,
  Indicator,
  IndicatorType,
  ThreatGroup,
} from "./types";

const DAY_MS = 24 * 3600 * 1000;
const WINDOW_DAYS = 7;
const SPARK_DAYS = 7;
const TOP_N = 5;

export interface WeeklyMetric {
  value: number;
  /** 7-day daily series, oldest → newest. */
  series: number[];
  /** Net change vs the prior 7 days. Positive = more this week. */
  deltaVsPrior: number;
}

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

export interface WeekOverview {
  /** New indicators created in the last 7 days. */
  newCount: WeeklyMetric;
  /** New indicators flagged internalObservation === true. Customer-fed; here
   *  for the analyst's eye, not as a platform KPI. */
  internallyObserved: WeeklyMetric;
  /** New indicators attributed to at least one threat group. */
  attributed: WeeklyMetric;
  /** New indicators carrying at least one MITRE technique tag. */
  techniqueTagged: WeeklyMetric;
  /** Indicator type mix among this week's arrivals. */
  typeMix: Record<IndicatorType, number>;
  /** Top threat groups by new-indicator count this week. */
  topGroups: RankedRow[];
  /** Top MITRE techniques by occurrence in this week's arrivals. */
  topTechniques: RankedRow[];
  /** Top activity classes by new-indicator count this week. */
  topActivities: RankedRow[];
}

export function computeWeekOverview(
  indicators: Indicator[],
  threatGroups: ThreatGroup[],
  now: number = Date.now()
): WeekOverview {
  const cutoff = now - WINDOW_DAYS * DAY_MS;
  const priorCutoff = now - 2 * WINDOW_DAYS * DAY_MS;
  const groupName = new Map(threatGroups.map((g) => [g.id, g.canonicalName]));

  const newThisWeek: Indicator[] = [];
  const newPrior: Indicator[] = [];
  for (const i of indicators) {
    const t = new Date(i.createdAt).getTime();
    if (t >= cutoff) newThisWeek.push(i);
    else if (t >= priorCutoff) newPrior.push(i);
  }

  // Daily sparklines for the four headline metrics. Oldest → newest. Each
  // bucket reflects the indicator population, not workflow events.
  const newSeries = bucketsByDay(newThisWeek.map((i) => new Date(i.createdAt).getTime()), now);
  const internallyObservedSeries = bucketsByDay(
    newThisWeek
      .filter((i) => i.internalObservation)
      .map((i) => new Date(i.createdAt).getTime()),
    now
  );
  const attributedSeries = bucketsByDay(
    newThisWeek
      .filter((i) => i.threatGroupIds.length > 0)
      .map((i) => new Date(i.createdAt).getTime()),
    now
  );
  const techniqueTaggedSeries = bucketsByDay(
    newThisWeek
      .filter((i) => (i.mitreTechniques?.length ?? 0) > 0)
      .map((i) => new Date(i.createdAt).getTime()),
    now
  );

  const newCount: WeeklyMetric = {
    value: newThisWeek.length,
    series: newSeries,
    deltaVsPrior: newThisWeek.length - newPrior.length,
  };
  const internallyObserved: WeeklyMetric = {
    value: newThisWeek.filter((i) => i.internalObservation).length,
    series: internallyObservedSeries,
    deltaVsPrior:
      newThisWeek.filter((i) => i.internalObservation).length -
      newPrior.filter((i) => i.internalObservation).length,
  };
  const attributed: WeeklyMetric = {
    value: newThisWeek.filter((i) => i.threatGroupIds.length > 0).length,
    series: attributedSeries,
    deltaVsPrior:
      newThisWeek.filter((i) => i.threatGroupIds.length > 0).length -
      newPrior.filter((i) => i.threatGroupIds.length > 0).length,
  };
  const techniqueTagged: WeeklyMetric = {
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

  // void-import to silence the unused-import linter if the consuming view
  // never calls groupTechniquesByTactic directly — keeps the catalog as the
  // canonical source even when only lookupTechnique is needed here.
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
  };
}

function bucketsByDay(timestamps: number[], now: number): number[] {
  const buckets = Array.from({ length: SPARK_DAYS }, () => 0);
  for (const t of timestamps) {
    const daysAgo = Math.floor((now - t) / DAY_MS);
    if (daysAgo < 0 || daysAgo >= SPARK_DAYS) continue;
    buckets[SPARK_DAYS - 1 - daysAgo] += 1;
  }
  return buckets;
}
