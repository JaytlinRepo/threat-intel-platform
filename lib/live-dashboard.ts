import type { IntelligenceRequirement, ThreatGroup } from "@/lib/types";

export const LIVE_RELEVANCE_FLOOR = 0.35;
export const LIVE_LAST_LOOK_KEY = "tg:home:last-look";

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

/** Demo IR matcher aligned with triage-row chips — live dashboard only. */
export function computeLiveDashboardIRCoverage(
  indicators: Array<{ threatGroupIds: string[]; activityClass: string }>,
  irs: IntelligenceRequirement[]
): Record<string, { matches: number }> {
  const map: Record<string, { matches: number }> = {};
  for (const ir of irs) {
    map[ir.id] = { matches: 0 };
  }
  for (const i of indicators) {
    for (const ir of irs.filter((x) => x.active)) {
      if (ir.id === "ir_apt_targeting_us") {
        if (i.threatGroupIds.some((g) => ["tg_apt29", "tg_volt"].includes(g))) {
          map[ir.id].matches++;
        }
      }
      if (ir.id === "ir_ransomware_initial_access") {
        if (
          ["malware_distribution", "phishing_infrastructure", "credential_harvesting", "exploit_kit"].includes(
            i.activityClass
          ) ||
          i.threatGroupIds.some((g) => ["tg_ta505", "tg_fin7"].includes(g))
        ) {
          map[ir.id].matches++;
        }
      }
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
        cardClass: "border-white/30 bg-white/[0.05] hover:bg-white/[0.08]",
        titleClass: "font-semibold text-[#D6D8D8]",
        bodyClass: "text-[#D6D8D8]/75",
      };
    case "p1":
      return {
        cardClass: "border-white/15 bg-white/[0.03] hover:bg-white/[0.04]",
        titleClass: "font-medium text-[#D6D8D8]",
        bodyClass: "text-[#D6D8D8]/70",
      };
    case "p2":
      return {
        cardClass: "border-white/10 bg-transparent hover:bg-white/[0.02]",
        titleClass: "font-medium text-[#D6D8D8]/80",
        bodyClass: "text-[#D6D8D8]/70",
      };
  }
}
