import type { ComputedCluster } from "./clusters";
import { CLUSTER_KIND_LABEL } from "./clusters";
import type { Campaign, Case, Indicator, PlatformEvent, ThreatGroup, Watchlist } from "./types";
import { formatEventSummary } from "./events";
import type { User } from "./types";

export function normalizeWorkbenchQuery(q: string): string {
  return q.trim().toLowerCase();
}

export function haystackIncludes(haystack: string, query: string): boolean {
  if (!query) return true;
  return haystack.toLowerCase().includes(query);
}

/** Substring filter for evidence-backed clusters shown on the Groups tab. */
export function filterClusters(
  clusters: ComputedCluster[],
  indicators: Indicator[],
  threatGroups: ThreatGroup[],
  rawQuery: string
): ComputedCluster[] {
  const q = normalizeWorkbenchQuery(rawQuery);
  if (!q) return clusters;
  return clusters.filter((c) => {
    if (haystackIncludes(String(c.groupId), q)) return true;
    if (haystackIncludes(c.label, q)) return true;
    if (haystackIncludes(c.bridge, q)) return true;
    if (haystackIncludes(CLUSTER_KIND_LABEL[c.kind], q)) return true;
    if (haystackIncludes(c.kind, q)) return true;
    if (c.customRuleName && haystackIncludes(c.customRuleName, q)) return true;
    const tg = c.threatGroupId ? threatGroups.find((g) => g.id === c.threatGroupId) : undefined;
    if (tg) {
      if (haystackIncludes(tg.canonicalName, q)) return true;
      if (tg.aliases.some((a) => haystackIncludes(a, q))) return true;
    }
    for (const id of c.indicatorIds) {
      const ind = indicators.find((i) => i.id === id);
      if (!ind) continue;
      if (haystackIncludes(ind.value, q)) return true;
      if (ind.tags.some((t) => haystackIncludes(t, q))) return true;
    }
    return false;
  });
}

export function filterCampaigns(
  campaigns: Campaign[],
  groups: ThreatGroup[],
  rawQuery: string
): Campaign[] {
  const q = normalizeWorkbenchQuery(rawQuery);
  if (!q) return campaigns;
  return campaigns.filter((c) => {
    if (haystackIncludes(c.name, q)) return true;
    if (haystackIncludes(c.summary, q)) return true;
    const group = groups.find((g) => g.id === c.threatGroupId);
    if (group && haystackIncludes(group.canonicalName, q)) return true;
    return false;
  });
}

export function filterCases(cases: Case[], rawQuery: string): Case[] {
  const q = normalizeWorkbenchQuery(rawQuery);
  if (!q) return cases;
  return cases.filter(
    (c) => haystackIncludes(c.title, q) || haystackIncludes(c.summary, q)
  );
}

export function filterWatchlists(watchlists: Watchlist[], rawQuery: string): Watchlist[] {
  const q = normalizeWorkbenchQuery(rawQuery);
  if (!q) return watchlists;
  return watchlists.filter((w) => {
    if (haystackIncludes(w.name, q)) return true;
    if (w.description && haystackIncludes(w.description, q)) return true;
    if (w.values.some((v) => haystackIncludes(v, q))) return true;
    return false;
  });
}

export function filterPlatformEvents(
  events: PlatformEvent[],
  users: User[],
  rawQuery: string
): PlatformEvent[] {
  const q = normalizeWorkbenchQuery(rawQuery);
  if (!q) return events;
  return events.filter((e) => {
    if (haystackIncludes(e.kind, q)) return true;
    if (haystackIncludes(formatEventSummary(e), q)) return true;
    const actor = e.actorId ? users.find((u) => u.id === e.actorId) : undefined;
    if (actor && haystackIncludes(actor.fullName, q)) return true;
    if (haystackIncludes(e.scope.kind, q)) return true;
    if (haystackIncludes(e.scope.id, q)) return true;
    return false;
  });
}
