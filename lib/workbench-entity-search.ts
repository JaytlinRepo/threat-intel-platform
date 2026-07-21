import type { ComputedCluster } from "./clusters";
import { CLUSTER_KIND_LABEL } from "./clusters";
import type {
  Campaign,
  Case,
  Indicator,
  PlatformEvent,
  SourceDocument,
  ThreatGroup,
} from "./types";
import { formatEventSummary } from "./events";
import type { User } from "./types";
import {
  ARRIVAL_KIND_LABEL,
  sourceDocumentArrivalKind,
} from "./source-document";
import {
  hasWorkbenchListFilters,
  isActiveWithinDays,
  parseWorkbenchListQuery,
  type WorkbenchListQuery,
} from "./workbench-list-query";

function resolveListQuery(input: string | WorkbenchListQuery): WorkbenchListQuery {
  return typeof input === "string" ? parseWorkbenchListQuery(input) : input;
}

export function normalizeWorkbenchQuery(q: string): string {
  return q.trim().toLowerCase();
}

export function haystackIncludes(haystack: string, query: string): boolean {
  if (!query) return true;
  return haystack.toLowerCase().includes(query);
}

function matchesThreatGroupIds(
  ids: string[] | undefined,
  threatGroupId: string | undefined
): boolean {
  if (!ids?.length) return true;
  return Boolean(threatGroupId && ids.includes(threatGroupId));
}

function matchesClusterKinds(
  kinds: WorkbenchListQuery["clusterKinds"],
  kind: ComputedCluster["kind"]
): boolean {
  if (!kinds?.length) return true;
  return kinds.includes(kind);
}

function matchesCaseStatuses(
  statuses: WorkbenchListQuery["caseStatuses"],
  status: Case["status"]
): boolean {
  if (!statuses?.length) return true;
  return statuses.includes(status);
}

function matchesCaseSeverities(
  severities: WorkbenchListQuery["caseSeverities"],
  severity: Case["severity"]
): boolean {
  if (!severities?.length) return true;
  return severities.includes(severity);
}

function matchesEventKinds(
  kinds: WorkbenchListQuery["eventKinds"],
  kind: PlatformEvent["kind"]
): boolean {
  if (!kinds?.length) return true;
  return kinds.includes(kind);
}

function caseMatchesThreatGroups(
  c: Case,
  ids: string[] | undefined,
  indicators: Indicator[]
): boolean {
  if (!ids?.length) return true;
  for (const indId of c.indicatorIds) {
    const ind = indicators.find((i) => i.id === indId);
    if (ind && ids.some((id) => ind.threatGroupIds.includes(id))) return true;
  }
  return false;
}

function clusterMatchesTags(
  c: ComputedCluster,
  tags: string[] | undefined,
  indicators: Indicator[]
): boolean {
  if (!tags?.length) return true;
  for (const id of c.indicatorIds) {
    const ind = indicators.find((i) => i.id === id);
    if (!ind) continue;
    if (tags.some((t) => ind.tags.map((x) => x.toLowerCase()).includes(t.toLowerCase()))) {
      return true;
    }
  }
  return false;
}

/** Substring filter for co-arrival groups (bulk / report SourceDocuments). */
export function filterSourceDocuments(
  documents: SourceDocument[],
  indicators: Indicator[],
  threatGroups: ThreatGroup[],
  listQuery: string | WorkbenchListQuery
): SourceDocument[] {
  const parsed = resolveListQuery(listQuery);
  if (!hasWorkbenchListFilters(parsed)) return documents;

  const q = normalizeWorkbenchQuery(parsed.text);
  return documents.filter((doc) => {
    const members = doc.indicatorIds
      .map((id) => indicators.find((indicator) => indicator.id === id))
      .filter((indicator): indicator is Indicator => Boolean(indicator));
    const hasInternal = members.some((indicator) => indicator.internalObservation);

    if (parsed.internalOnly && !hasInternal) return false;
    if (
      parsed.activeWithinDays !== undefined &&
      !isActiveWithinDays(doc.uploadedAt, parsed.activeWithinDays)
    ) {
      return false;
    }
    if (parsed.threatGroupIds?.length) {
      const memberGroupIds = new Set(members.flatMap((indicator) => indicator.threatGroupIds));
      if (!parsed.threatGroupIds.some((id) => memberGroupIds.has(id))) return false;
    }
    if (parsed.tags?.length) {
      const memberTags = members.flatMap((indicator) => indicator.tags);
      if (
        !parsed.tags.some((tag) =>
          memberTags.some((memberTag) => memberTag.toLowerCase() === tag.toLowerCase())
        )
      ) {
        return false;
      }
    }

    if (!q) return true;
    const kind = sourceDocumentArrivalKind(doc);
    if (haystackIncludes(doc.filename, q)) return true;
    if (haystackIncludes(ARRIVAL_KIND_LABEL[kind], q)) return true;
    if (haystackIncludes(kind, q)) return true;
    if (haystackIncludes(doc.sourceOfObservation, q)) return true;
    if (haystackIncludes(doc.sourceOfObservation.replace(/_/g, " "), q)) return true;
    for (const indicator of members) {
      if (haystackIncludes(indicator.value, q)) return true;
      if (indicator.tags.some((tag) => haystackIncludes(tag, q))) return true;
      for (const groupId of indicator.threatGroupIds) {
        const group = threatGroups.find((tg) => tg.id === groupId);
        if (group && haystackIncludes(group.canonicalName, q)) return true;
        if (group?.aliases.some((alias) => haystackIncludes(alias, q))) return true;
      }
    }
    return false;
  });
}

/** @deprecated Prefer filterSourceDocuments for Workbench Groups. Kept for Intelligence cluster tests. */
export function filterClusters(
  clusters: ComputedCluster[],
  indicators: Indicator[],
  threatGroups: ThreatGroup[],
  listQuery: string | WorkbenchListQuery
): ComputedCluster[] {
  const parsed = resolveListQuery(listQuery);
  if (!hasWorkbenchListFilters(parsed)) return clusters;

  const q = normalizeWorkbenchQuery(parsed.text);
  return clusters.filter((c) => {
    if (parsed.internalOnly && !c.hasInternal) return false;
    if (
      parsed.activeWithinDays !== undefined &&
      !isActiveWithinDays(c.lastSeen, parsed.activeWithinDays)
    ) {
      return false;
    }
    if (!matchesThreatGroupIds(parsed.threatGroupIds, c.threatGroupId)) return false;
    if (!matchesClusterKinds(parsed.clusterKinds, c.kind)) return false;
    if (!clusterMatchesTags(c, parsed.tags, indicators)) return false;
    if (!q) return true;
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
  listQuery: string | WorkbenchListQuery
): Campaign[] {
  const parsed = resolveListQuery(listQuery);
  if (!hasWorkbenchListFilters(parsed)) return campaigns;

  const q = normalizeWorkbenchQuery(parsed.text);
  return campaigns.filter((c) => {
    if (
      parsed.activeWithinDays !== undefined &&
      !isActiveWithinDays(c.startedAt, parsed.activeWithinDays)
    ) {
      return false;
    }
    if (!matchesThreatGroupIds(parsed.threatGroupIds, c.threatGroupId)) return false;
    if (!q) return true;
    if (haystackIncludes(c.name, q)) return true;
    if (haystackIncludes(c.summary, q)) return true;
    const group = groups.find((g) => g.id === c.threatGroupId);
    if (group && haystackIncludes(group.canonicalName, q)) return true;
    return false;
  });
}

export function filterCases(
  cases: Case[],
  listQuery: string | WorkbenchListQuery,
  indicators: Indicator[] = []
): Case[] {
  const parsed = resolveListQuery(listQuery);
  if (!hasWorkbenchListFilters(parsed)) return cases;

  const q = normalizeWorkbenchQuery(parsed.text);
  return cases.filter((c) => {
    if (
      parsed.activeWithinDays !== undefined &&
      !isActiveWithinDays(c.createdAt, parsed.activeWithinDays)
    ) {
      return false;
    }
    if (!matchesCaseStatuses(parsed.caseStatuses, c.status)) return false;
    if (!matchesCaseSeverities(parsed.caseSeverities, c.severity)) return false;
    if (!caseMatchesThreatGroups(c, parsed.threatGroupIds, indicators)) return false;
    if (!q) return true;
    return haystackIncludes(c.title, q) || haystackIncludes(c.summary, q);
  });
}

export function filterPlatformEvents(
  events: PlatformEvent[],
  users: User[],
  listQuery: string | WorkbenchListQuery
): PlatformEvent[] {
  const parsed = resolveListQuery(listQuery);
  if (!hasWorkbenchListFilters(parsed)) return events;

  const q = normalizeWorkbenchQuery(parsed.text);
  return events.filter((e) => {
    if (
      parsed.activeWithinDays !== undefined &&
      !isActiveWithinDays(e.at, parsed.activeWithinDays)
    ) {
      return false;
    }
    if (!matchesEventKinds(parsed.eventKinds, e.kind)) return false;
    if (!q) return true;
    if (haystackIncludes(e.kind, q)) return true;
    if (haystackIncludes(formatEventSummary(e), q)) return true;
    const actor = e.actorId ? users.find((u) => u.id === e.actorId) : undefined;
    if (actor && haystackIncludes(actor.fullName, q)) return true;
    if (haystackIncludes(e.scope.kind, q)) return true;
    if (haystackIncludes(e.scope.id, q)) return true;
    return false;
  });
}
