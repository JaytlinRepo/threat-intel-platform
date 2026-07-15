import type { Bucket, Indicator, IntelligenceRequirement, ThreatGroup } from "@/lib/types";
import { bucketFromScore } from "./scoring";
import { computeIRMatches } from "./ir-match";

export const LIVE_RELEVANCE_FLOOR = 0.35;
export const LIVE_LAST_LOOK_KEY = "tg:home:last-look";

const SUPPRESSED_QUEUE_BUCKETS = new Set<Bucket>(["low", "benign", "unknown"]);

export function isLiveQueueBucketSuppressed(score: number): boolean {
  return SUPPRESSED_QUEUE_BUCKETS.has(bucketFromScore(score));
}

export const LIVE_ANALYST_QUALITY_SERIES: Record<string, number[]> = {
  u_priya: [88, 89, 90, 91, 91, 92, 92],
  u_kira: [90, 90, 91, 91, 92, 92, 93],
};

export const LIVE_ANALYST_LEVER: Record<string, string> = {
  u_priya: "APT-focused · favors C2 + lateral-movement over commodity",
  u_kira: "Admin · platform-wide visibility",
};

export function formatLiveDashboardHours(h: number): string {
  if (h < 1) return "<1h";
  if (h < 48) return `${Math.round(h)}h`;
  const days = h / 24;
  return `${days.toFixed(1)}d`;
}

export function formatLiveDashboardClock(d: Date): string {
  const hh = d.getHours().toString().padStart(2, "0");
  const mm = d.getMinutes().toString().padStart(2, "0");
  return `${hh}:${mm}`;
}

/** IR matcher for live dashboard tiles — uses the same engine as triage rows. */
export function computeLiveDashboardIRCoverage(
  indicators: Indicator[],
  irs: IntelligenceRequirement[],
  groups: ThreatGroup[]
): Record<string, { matches: number }> {
  const map: Record<string, { matches: number }> = {};
  for (const ir of irs) {
    map[ir.id] = { matches: 0 };
  }
  for (const indicator of indicators) {
    for (const irId of computeIRMatches(indicator, irs, groups)) {
      map[irId].matches += 1;
    }
  }
  return map;
}

export function computeLiveDashboardActiveGroups(
  queueIndicators: Array<{ threatGroupIds: string[] }>,
  groups: ThreatGroup[]
): Array<{ id: string; name: string; count: number }> {
  const counts: Record<string, number> = {};
  for (const i of queueIndicators) {
    for (const gid of i.threatGroupIds) {
      counts[gid] = (counts[gid] ?? 0) + 1;
    }
  }
  return Object.entries(counts)
    .map(([id, count]) => {
      const g = groups.find((x) => x.id === id);
      return { id, name: g?.canonicalName ?? id, count };
    })
    .sort((a, b) => b.count - a.count);
}

export function priorityTier(p: "p0" | "p1" | "p2") {
  switch (p) {
    case "p0":
      return {
        cardClass: "border-foreground/30 bg-foreground/[0.05] hover:bg-foreground/[0.08]",
        titleClass: "font-semibold text-foreground",
        bodyClass: "text-foreground/75",
      };
    case "p1":
      return {
        cardClass: "border-foreground/15 bg-foreground/[0.03] hover:bg-foreground/[0.04]",
        titleClass: "font-medium text-foreground",
        bodyClass: "text-foreground/70",
      };
    case "p2":
      return {
        cardClass: "border-foreground/10 bg-transparent hover:bg-foreground/[0.02]",
        titleClass: "font-medium text-foreground/80",
        bodyClass: "text-foreground/70",
      };
  }
}
