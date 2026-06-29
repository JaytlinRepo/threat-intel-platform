// Pure aggregation helpers consumed by the dashboard views. No store writes,
// no side effects — typed entities in, typed rows out. Tested by
// tests/dashboard-data.test.ts.

import type {
  BypassCause,
  Case,
  Disposition,
  Evidence,
  PlatformEvent,
  Source,
  SourceCategory,
  User,
} from "./types";

export interface SourcePerformanceRow {
  sourceId: string;
  sourceName: string;
  category: SourceCategory;
  reliability: number;
  deltaInWindow: number;
  blocksContributed: number;
  falsePositives: number;
}

export interface AnalystWorkloadRow {
  analystId: string;
  fullName: string;
  openCases: number;
  inProgressCases: number;
  total: number;
}

export interface BypassPatternRow {
  cause: BypassCause;
  count: number;
}

export interface DispositionDayBucket {
  blocked: number;
  bypassed: number;
  falsePositive: number;
  noEncounter: number;
}

export interface AttributionSplit {
  internal: number;
  external: number;
  ratioInternal: number;
}

export interface MoMDelta<K extends string> {
  kind: K;
  current: number;
  previous: number;
  delta: number;
  deltaPercent: number;
}

const HOUR_MS = 3600 * 1000;
const DAY_MS = 24 * HOUR_MS;

function isWithinDays(iso: string, windowDays: number, now: number = Date.now()): boolean {
  const cutoff = now - windowDays * DAY_MS;
  return new Date(iso).getTime() >= cutoff;
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. Source performance — one row per source with delta from events + counts
//    from dispositions in the window.

export function aggregateSourcePerformance(
  events: PlatformEvent[],
  sources: Source[],
  dispositions: Disposition[],
  windowDays: number,
  evidenceByIndicator?: Map<string, Evidence[]>,
  now: number = Date.now()
): SourcePerformanceRow[] {

  const deltaBySource = new Map<string, number>();
  for (const event of events) {
    if (event.kind !== "source.reliability_changed") continue;
    if (!isWithinDays(event.at, windowDays, now)) continue;
    const id = event.payload.sourceId;
    deltaBySource.set(id, (deltaBySource.get(id) ?? 0) + event.payload.delta);
  }

  const blocksBySource = new Map<string, number>();
  const fpBySource = new Map<string, number>();
  for (const disposition of dispositions) {
    if (!isWithinDays(disposition.deployedAt, windowDays, now)) continue;
    const evidenceForIndicator = evidenceByIndicator?.get(disposition.indicatorId) ?? [];
    const contributingSourceIds = new Set(evidenceForIndicator.map((e) => e.sourceId));
    for (const sourceId of contributingSourceIds) {
      if (disposition.outcome === "blocked") {
        blocksBySource.set(sourceId, (blocksBySource.get(sourceId) ?? 0) + 1);
      } else if (disposition.outcome === "false_positive") {
        fpBySource.set(sourceId, (fpBySource.get(sourceId) ?? 0) + 1);
      }
    }
  }

  return sources
    .map((source) => ({
      sourceId: source.id,
      sourceName: source.name,
      category: source.category,
      reliability: source.reliability,
      deltaInWindow: deltaBySource.get(source.id) ?? 0,
      blocksContributed: blocksBySource.get(source.id) ?? 0,
      falsePositives: fpBySource.get(source.id) ?? 0,
    }))
    .sort((a, b) => b.blocksContributed - a.blocksContributed || a.sourceName.localeCompare(b.sourceName));
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Analyst workload — open + in-progress case counts per assignee.

export function aggregateAnalystWorkload(cases: Case[], users: User[]): AnalystWorkloadRow[] {
  const usersById = new Map(users.map((u) => [u.id, u]));
  const byAnalyst = new Map<string, { open: number; inProgress: number }>();

  for (const c of cases) {
    if (c.status !== "open" && c.status !== "in_progress") continue;
    const bucket = byAnalyst.get(c.assignedTo) ?? { open: 0, inProgress: 0 };
    if (c.status === "open") bucket.open += 1;
    else bucket.inProgress += 1;
    byAnalyst.set(c.assignedTo, bucket);
  }

  return Array.from(byAnalyst.entries())
    .map(([analystId, counts]) => ({
      analystId,
      fullName: usersById.get(analystId)?.fullName ?? analystId,
      openCases: counts.open,
      inProgressCases: counts.inProgress,
      total: counts.open + counts.inProgress,
    }))
    .sort((a, b) => b.total - a.total || a.fullName.localeCompare(b.fullName));
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Disposition outcomes — daily buckets for the closed-loop chart. Oldest
//    day first; length === windowDays.

export function aggregateDispositionOutcomesByDay(
  dispositions: Disposition[],
  windowDays: number,
  now: number = Date.now()
): DispositionDayBucket[] {
  const buckets: DispositionDayBucket[] = Array.from({ length: windowDays }, () => ({
    blocked: 0,
    bypassed: 0,
    falsePositive: 0,
    noEncounter: 0,
  }));

  for (const disposition of dispositions) {
    const deployedAt = new Date(disposition.deployedAt).getTime();
    const daysAgo = Math.floor((now - deployedAt) / DAY_MS);
    if (daysAgo < 0 || daysAgo >= windowDays) continue;
    const index = windowDays - 1 - daysAgo;
    switch (disposition.outcome) {
      case "blocked":
        buckets[index]!.blocked += 1;
        break;
      case "bypassed":
        buckets[index]!.bypassed += 1;
        break;
      case "false_positive":
        buckets[index]!.falsePositive += 1;
        break;
      case "no_encounter":
        buckets[index]!.noEncounter += 1;
        break;
    }
  }

  return buckets;
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. Bypass patterns — by cause, sorted desc, zero-count omitted.

export function aggregateBypassPatterns(
  dispositions: Disposition[],
  windowDays: number,
  now: number = Date.now()
): BypassPatternRow[] {
  const counts = new Map<BypassCause, number>();
  for (const disposition of dispositions) {
    if (disposition.outcome !== "bypassed") continue;
    if (!disposition.bypassCause) continue;
    if (!isWithinDays(disposition.deployedAt, windowDays, now)) continue;
    counts.set(disposition.bypassCause, (counts.get(disposition.bypassCause) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .filter(([, count]) => count > 0)
    .map(([cause, count]) => ({ cause, count }))
    .sort((a, b) => b.count - a.count);
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. Internal vs external attribution — blocks split by whichever source
//    category contributed the most evidence weight per blocked indicator. Ties
//    broken deterministically by sourceId.

export function aggregateInternalVsExternalAttribution(
  dispositions: Disposition[],
  evidence: Evidence[],
  sources: Source[]
): AttributionSplit {
  const sourceById = new Map(sources.map((s) => [s.id, s]));
  const evidenceByIndicator = new Map<string, Evidence[]>();
  for (const ev of evidence) {
    if (ev.subjectKind !== "indicator") continue;
    const list = evidenceByIndicator.get(ev.subjectId) ?? [];
    list.push(ev);
    evidenceByIndicator.set(ev.subjectId, list);
  }

  let internal = 0;
  let external = 0;
  for (const disposition of dispositions) {
    if (disposition.outcome !== "blocked") continue;
    const indicatorEvidence = evidenceByIndicator.get(disposition.indicatorId) ?? [];
    if (indicatorEvidence.length === 0) {
      external += 1;
      continue;
    }
    const weightByCategory = new Map<SourceCategory, { weight: number; firstSourceId: string }>();
    for (const ev of indicatorEvidence) {
      const source = sourceById.get(ev.sourceId);
      if (!source) continue;
      const weight = source.reliability * ev.sourceConfidence;
      const bucket = weightByCategory.get(source.category);
      if (!bucket) {
        weightByCategory.set(source.category, { weight, firstSourceId: ev.sourceId });
      } else {
        bucket.weight += weight;
        if (ev.sourceId < bucket.firstSourceId) bucket.firstSourceId = ev.sourceId;
      }
    }
    if (weightByCategory.size === 0) {
      external += 1;
      continue;
    }
    const winner = Array.from(weightByCategory.entries()).sort((a, b) => {
      if (b[1].weight !== a[1].weight) return b[1].weight - a[1].weight;
      return a[1].firstSourceId.localeCompare(b[1].firstSourceId);
    })[0][0];
    if (winner === "internal") internal += 1;
    else external += 1;
  }

  const total = internal + external;
  return {
    internal,
    external,
    ratioInternal: total === 0 ? 0 : internal / total,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. Month-over-month delta — prior 30d vs current 30d. The kind parameter
//    selects which metric to diff so the same helper backs all rows in the MoM
//    panel.

export type MoMMetricKind = "blocks" | "bypasses" | "false_positives" | "submissions";

export function monthOverMonthDelta(
  events: PlatformEvent[],
  dispositions: Disposition[],
  kind: MoMMetricKind,
  now: number = Date.now()
): MoMDelta<MoMMetricKind> {
  const currentStart = now - 30 * DAY_MS;
  const previousStart = now - 60 * DAY_MS;

  const count = (rangeStart: number, rangeEnd: number) => {
    if (kind === "submissions") {
      return events.filter((e) => {
        if (e.kind !== "indicator.submitted") return false;
        const t = new Date(e.at).getTime();
        return t >= rangeStart && t < rangeEnd;
      }).length;
    }
    const outcome: Disposition["outcome"] =
      kind === "blocks" ? "blocked" : kind === "bypasses" ? "bypassed" : "false_positive";
    return dispositions.filter((d) => {
      if (d.outcome !== outcome) return false;
      const t = new Date(d.deployedAt).getTime();
      return t >= rangeStart && t < rangeEnd;
    }).length;
  };

  const current = count(currentStart, now);
  const previous = count(previousStart, currentStart);
  const delta = current - previous;
  const deltaPercent = previous === 0 ? (current === 0 ? 0 : 100) : (delta / previous) * 100;

  return { kind, current, previous, delta, deltaPercent };
}
