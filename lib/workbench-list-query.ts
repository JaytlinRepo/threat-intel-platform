/** Lightweight NL parsing for non-indicator workbench tabs (groups, campaigns, etc.). */

import type { ClusterKind } from "./clusters";
import {
  bindVocabulary,
  hasVocabularyBindings,
  stripVocabularyPhrases,
  type VocabularyBindings,
} from "./search-vocabulary";
import type { CaseSeverity, CaseStatus, EventKind } from "./types";
import type { WorkbenchEntityTab } from "./workbench-tabs";

export interface WorkbenchListQuery {
  /** Remaining substring after stripping time windows and tab filler words. */
  text: string;
  /** Filter entities active within this many days (cluster lastSeen, campaign startedAt, etc.). */
  activeWithinDays?: number;
  internalOnly?: boolean;
  threatGroupIds?: string[];
  tags?: string[];
  clusterKinds?: ClusterKind[];
  caseStatuses?: CaseStatus[];
  caseSeverities?: CaseSeverity[];
  eventKinds?: EventKind[];
}

const TAB_ENTITY_WORDS = new Set([
  "group",
  "groups",
  "cluster",
  "clusters",
  "campaign",
  "campaigns",
  "event",
  "events",
  "watchlist",
  "watchlists",
  "case",
  "cases",
  "indicator",
  "indicators",
  "iocs",
  "ioc",
]);

const LIST_STOP_WORDS = new Set([
  "a",
  "an",
  "active",
  "ago",
  "all",
  "and",
  "are",
  "about",
  "for",
  "from",
  "get",
  "have",
  "in",
  "is",
  "me",
  "of",
  "or",
  "our",
  "show",
  "that",
  "the",
  "this",
  "to",
  "we",
  "with",
]);

function parseActiveWithinDays(lower: string): { days?: number; stripped: string } {
  let stripped = lower;
  let days: number | undefined;

  const twentyFourHour = /(last|past)\s+(24\s*h(ours?)?|day)\b|today|last\s+night/.exec(lower);
  const sevenDay = /(last|past|this)\s+(week|7\s*d(ays?)?)\b/.exec(lower);
  const thirtyDay = /(last|past)\s+(month|30\s*d(ays?)?)\b/.exec(lower);
  const numericDays = /(last|past|within)\s+(\d+)\s*d(ays?)?\b/.exec(lower);
  const daysAgo = /(\d+)\s*d(ays?)?\s+ago\b/.exec(lower);
  const activeDays =
    /\bactive\s+(?:within\s+)?(?:the\s+)?(?:last\s+)?(\d+)\s*d(ays?)?\b/.exec(lower);
  const recent =
    /\brecent(ly)?\b/.test(lower) &&
    !sevenDay &&
    !twentyFourHour &&
    !thirtyDay &&
    !numericDays &&
    !daysAgo &&
    !activeDays;

  if (twentyFourHour) {
    days = 1;
    stripped = stripped.replace(twentyFourHour[0], " ");
  } else if (sevenDay) {
    days = 7;
    stripped = stripped.replace(sevenDay[0], " ");
  } else if (thirtyDay) {
    days = 30;
    stripped = stripped.replace(thirtyDay[0], " ");
  } else if (numericDays) {
    days = Number(numericDays[2]);
    stripped = stripped.replace(numericDays[0], " ");
  } else if (daysAgo) {
    days = Number(daysAgo[1]);
    stripped = stripped.replace(daysAgo[0], " ");
  } else if (activeDays) {
    days = Number(activeDays[1]);
    stripped = stripped.replace(activeDays[0], " ");
  } else if (recent) {
    days = 7;
    stripped = stripped.replace(/\brecent(ly)?\b/g, " ");
  }

  stripped = stripped
    .replace(/\bin\s+(the|our|my)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return { days, stripped };
}

function vocabularyToQuery(v: VocabularyBindings): Partial<WorkbenchListQuery> {
  const patch: Partial<WorkbenchListQuery> = {};
  if (v.threatGroupIds.length > 0) patch.threatGroupIds = v.threatGroupIds;
  if (v.tags.length > 0) patch.tags = v.tags;
  if (v.clusterKinds.length > 0) patch.clusterKinds = v.clusterKinds;
  if (v.caseStatuses.length > 0) patch.caseStatuses = v.caseStatuses;
  if (v.caseSeverities.length > 0) patch.caseSeverities = v.caseSeverities;
  if (v.eventKinds.length > 0) patch.eventKinds = v.eventKinds;
  return patch;
}

export function parseWorkbenchListQuery(
  raw: string,
  tab?: WorkbenchEntityTab
): WorkbenchListQuery {
  const lower = raw.trim().toLowerCase().replace(/['’]/g, "'");
  if (!lower) return { text: "" };

  let working = lower;
  let internalOnly = false;

  if (/internally\s*(observed|seen|hit|hits)?/.test(working) || /\binternal\b/.test(working)) {
    internalOnly = true;
    working = working
      .replace(/internally\s*(observed|seen|hit|hits)?/g, " ")
      .replace(/\binternal\b/g, " ");
  }

  const vocab = bindVocabulary(working);
  working = stripVocabularyPhrases(working);

  const { days, stripped } = parseActiveWithinDays(working);
  working = stripped;

  const text = working
    .split(/\s+/)
    .filter((token) => token && !TAB_ENTITY_WORDS.has(token) && !LIST_STOP_WORDS.has(token))
    .join(" ")
    .trim();

  const query: WorkbenchListQuery = {
    text,
    activeWithinDays: days,
    internalOnly: internalOnly || undefined,
    ...vocabularyToQuery(vocab),
  };

  if (tab === "/workbench/campaigns" || tab === "/workbench/groups") {
    // keep threat groups + tags
    delete query.caseStatuses;
    delete query.caseSeverities;
    delete query.eventKinds;
    if (tab === "/workbench/campaigns") delete query.clusterKinds;
  } else if (tab === "/workbench/cases") {
    delete query.clusterKinds;
    delete query.eventKinds;
    delete query.tags;
  } else if (tab === "/workbench/events") {
    delete query.clusterKinds;
    delete query.caseStatuses;
    delete query.caseSeverities;
    delete query.threatGroupIds;
    delete query.tags;
  } else if (tab === "/workbench/watchlists") {
    delete query.clusterKinds;
    delete query.caseStatuses;
    delete query.caseSeverities;
    delete query.eventKinds;
    delete query.threatGroupIds;
    delete query.tags;
  }

  return query;
}

export function hasWorkbenchListFilters(parsed: WorkbenchListQuery): boolean {
  return Boolean(
    parsed.text ||
      parsed.activeWithinDays !== undefined ||
      parsed.internalOnly ||
      (parsed.threatGroupIds?.length ?? 0) > 0 ||
      (parsed.tags?.length ?? 0) > 0 ||
      (parsed.clusterKinds?.length ?? 0) > 0 ||
      (parsed.caseStatuses?.length ?? 0) > 0 ||
      (parsed.caseSeverities?.length ?? 0) > 0 ||
      (parsed.eventKinds?.length ?? 0) > 0
  );
}

const THREAT_GROUP_LABEL: Record<string, string> = {
  tg_apt29: "APT29 / NOBELIUM",
  tg_volt: "Volt Typhoon",
  tg_ta505: "TA505",
  tg_fin7: "FIN7",
};

const CLUSTER_KIND_LABEL: Record<ClusterKind, string> = {
  infrastructure: "Infrastructure clusters",
  artifact: "Artifact clusters",
  emergent: "Discovered clusters",
  custom: "Custom rule clusters",
  attribution: "Attribution clusters",
  behavioral: "Behavioral clusters",
  source: "Source clusters",
};

const CASE_STATUS_LABEL: Record<string, string> = {
  open: "Open cases",
  in_progress: "In progress",
  suspended: "Suspended",
  resolved_true_positive: "True positive",
  resolved_false_positive: "False positive",
  resolved_benign_true: "Resolved benign",
  resolved_scope_changed: "Scope changed",
  cold: "Cold cases",
};

const CASE_SEVERITY_LABEL: Record<CaseSeverity, string> = {
  critical: "Critical severity",
  elevated: "Elevated severity",
  routine: "Routine severity",
};

const EVENT_KIND_LABEL: Partial<Record<EventKind, string>> = {
  "indicator.submitted": "Indicator submitted",
  "indicator.promoted": "Indicator promoted",
  "indicator.enriched": "Indicator enriched",
  "case.created": "Case created",
  "case.state_changed": "Case state changed",
  "case.note_added": "Case note added",
  "disposition.received": "Disposition received",
  "source.reliability_changed": "Source reliability changed",
  "integration.paused": "Integration paused",
  "integration.resumed": "Integration resumed",
};

export function describeWorkbenchListQuery(parsed: WorkbenchListQuery): string[] {
  const chips: string[] = [];
  if (parsed.activeWithinDays === 1) chips.push("Seen in the last 24 hours");
  else if (parsed.activeWithinDays === 7) chips.push("Seen in the last week");
  else if (parsed.activeWithinDays === 30) chips.push("Seen in the last month");
  else if (parsed.activeWithinDays !== undefined) {
    chips.push(`Active in the last ${parsed.activeWithinDays} days`);
  }
  if (parsed.internalOnly) chips.push("Internal observations only");
  for (const id of parsed.threatGroupIds ?? []) {
    chips.push(THREAT_GROUP_LABEL[id] ?? id);
  }
  for (const k of parsed.clusterKinds ?? []) {
    chips.push(CLUSTER_KIND_LABEL[k] ?? k);
  }
  for (const s of parsed.caseStatuses ?? []) {
    chips.push(CASE_STATUS_LABEL[s] ?? s);
  }
  for (const s of parsed.caseSeverities ?? []) {
    chips.push(CASE_SEVERITY_LABEL[s] ?? s);
  }
  for (const k of parsed.eventKinds ?? []) {
    chips.push(EVENT_KIND_LABEL[k] ?? k.replace(/\./g, " "));
  }
  for (const t of parsed.tags ?? []) {
    chips.push(`Tag: ${t}`);
  }
  if (parsed.text) chips.push(`Contains "${parsed.text}"`);
  return chips;
}

export function isActiveWithinDays(iso: string, days: number, now = Date.now()): boolean {
  const cutoff = now - days * 24 * 3600 * 1000;
  return new Date(iso).getTime() >= cutoff;
}

export const EMPTY_WORKBENCH_LIST_QUERY: WorkbenchListQuery = { text: "" };

export interface EntityInterpretationResult {
  query: WorkbenchListQuery;
  confidence: "high" | "medium" | "low";
  ambiguities: { token: string; options: string[] }[];
}

export function interpretEntityListQuery(
  input: string,
  tab?: WorkbenchEntityTab
): EntityInterpretationResult {
  const query = parseWorkbenchListQuery(input, tab);
  return {
    query,
    confidence: hasWorkbenchListFilters(query) ? "high" : "low",
    ambiguities: [],
  };
}

/** True when the analyst named an explicit day count (Azure must not round these to week/month). */
export function inputHasExplicitDayWindow(input: string): boolean {
  return /\b\d+\s*d(ays?)?\b/i.test(input);
}

/** True when vocabulary bindings are present (Azure should not drop them). */
export function inputHasVocabularyBindings(input: string): boolean {
  return hasVocabularyBindings(bindVocabulary(input));
}
