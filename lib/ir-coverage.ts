// IR coverage — turns a static PIR list into a working dashboard.
// Pure aggregation. Given an IR + the indicator/evidence corpus, computes:
//   - total matches
//   - new this week
//   - most-recent-match timestamp
//   - top contributing source
//   - daily series for a 30-day sparkline
//   - coverage status (healthy / low / dark)
//
// The CTI lead lands on the IR list and sees "what needs my attention this
// week" instead of "here is a list of priorities."
//
// No store reads, no side effects. Tested by tests/ir-coverage.test.ts.

import type {
  Evidence,
  Indicator,
  IntelligenceRequirement,
  Source,
  ThreatGroup,
} from "./types";
import { computeIRMatches } from "@/components/triage/triage-row";

const DAY_MS = 24 * 3600 * 1000;
const SPARKLINE_DAYS = 30;
const FRESH_DAYS = 7;
const STALE_DAYS = 30;

export type CoverageStatus = "healthy" | "low" | "dark";

export interface TopContributor {
  sourceId: string;
  sourceName: string;
  evidenceCount: number;
  /** Share of total evidence count across all matching indicators, 0..1. */
  share: number;
}

export interface IRCoverage {
  irId: string;
  status: CoverageStatus;
  totalMatches: number;
  /** Indicators created within the trailing 7 days. */
  newThisWeek: number;
  /** Most recent matching indicator's createdAt, or null if none. */
  mostRecent: string | null;
  /** Per-day match count over the trailing 30 days, oldest → newest. */
  dailySeries: number[];
  topContributor: TopContributor | null;
}

/**
 * Compute a coverage summary for a single IR.
 *
 * `status` heuristic:
 *   - dark   — IR is active but no match has been seen in the last 30 days
 *   - low    — matches exist, but nothing within the last 7 days (going dormant)
 *   - healthy — at least one match in the last 7 days
 *
 * Inactive IRs always return status "dark" — a paused IR isn't really
 * "healthy" even if it was generating matches before it was paused.
 */
export function computeIRCoverage(
  ir: IntelligenceRequirement,
  indicators: Indicator[],
  evidence: Evidence[],
  groups: ThreatGroup[],
  sources: Record<string, Source>,
  now: number = Date.now()
): IRCoverage {
  const matchingIndicators = indicators.filter((i) =>
    computeIRMatches(i, [ir], groups).includes(ir.id)
  );

  const indicatorIds = new Set(matchingIndicators.map((i) => i.id));

  // Bucket per-day match counts over the trailing 30 days, oldest → newest.
  const dailySeries = Array.from({ length: SPARKLINE_DAYS }, () => 0);
  let newThisWeek = 0;
  let mostRecentMs = 0;
  for (const i of matchingIndicators) {
    const t = new Date(i.createdAt).getTime();
    if (t > mostRecentMs) mostRecentMs = t;
    const daysAgo = Math.floor((now - t) / DAY_MS);
    if (daysAgo >= 0 && daysAgo < SPARKLINE_DAYS) {
      dailySeries[SPARKLINE_DAYS - 1 - daysAgo] += 1;
    }
    if (daysAgo >= 0 && daysAgo < FRESH_DAYS) newThisWeek += 1;
  }

  // Top contributor — source with the most evidence claims across matching
  // indicators. Concentration matters; if one source contributes 90% of
  // matches, the IR's coverage is single-source-of-truth fragile.
  const counts = new Map<string, number>();
  let totalEvidence = 0;
  for (const ev of evidence) {
    if (ev.subjectKind !== "indicator") continue;
    if (!indicatorIds.has(ev.subjectId)) continue;
    counts.set(ev.sourceId, (counts.get(ev.sourceId) ?? 0) + 1);
    totalEvidence += 1;
  }
  let topContributor: TopContributor | null = null;
  for (const [sourceId, count] of counts) {
    if (!topContributor || count > topContributor.evidenceCount) {
      topContributor = {
        sourceId,
        sourceName: sources[sourceId]?.name ?? sourceId,
        evidenceCount: count,
        share: totalEvidence === 0 ? 0 : count / totalEvidence,
      };
    }
  }

  const ageDaysMostRecent =
    mostRecentMs === 0 ? Infinity : Math.floor((now - mostRecentMs) / DAY_MS);

  let status: CoverageStatus;
  if (!ir.active) {
    status = "dark";
  } else if (matchingIndicators.length === 0 || ageDaysMostRecent >= STALE_DAYS) {
    status = "dark";
  } else if (ageDaysMostRecent >= FRESH_DAYS) {
    status = "low";
  } else {
    status = "healthy";
  }

  return {
    irId: ir.id,
    status,
    totalMatches: matchingIndicators.length,
    newThisWeek,
    mostRecent: mostRecentMs === 0 ? null : new Date(mostRecentMs).toISOString(),
    dailySeries,
    topContributor,
  };
}

/** Sort key for status — "dark" first, "low" second, "healthy" last. */
export function coverageStatusRank(status: CoverageStatus): number {
  switch (status) {
    case "dark":
      return 0;
    case "low":
      return 1;
    case "healthy":
      return 2;
  }
}
