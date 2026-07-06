import { createWorkbenchColumnStore } from "./workbench-list-columns";

export type GroupListColumnId =
  | "name"
  | "group_id"
  | "kind"
  | "bridge"
  | "indicators"
  | "active_range"
  | "internal";

export const GROUP_LIST_COLUMNS = createWorkbenchColumnStore<GroupListColumnId>({
  order: ["name", "group_id", "kind", "bridge", "indicators", "active_range", "internal"],
  labels: {
    name: "Group",
    group_id: "ID",
    kind: "Kind",
    bridge: "Linked by",
    indicators: "Indicators",
    active_range: "Active",
    internal: "Internal",
  },
  defaultVisible: ["name", "group_id", "kind", "bridge", "indicators", "active_range"],
  storageKey: "tg:workbench:groups-columns",
  requiredColumn: "name",
});

export type CampaignListColumnId =
  | "name"
  | "threat_group"
  | "summary"
  | "started"
  | "ended"
  | "indicators";

export const CAMPAIGN_LIST_COLUMNS = createWorkbenchColumnStore<CampaignListColumnId>({
  order: ["name", "threat_group", "summary", "started", "ended", "indicators"],
  labels: {
    name: "Campaign",
    threat_group: "Threat actor",
    summary: "Summary",
    started: "Started",
    ended: "Ended",
    indicators: "Indicators",
  },
  defaultVisible: ["name", "threat_group", "summary", "started", "indicators"],
  storageKey: "tg:workbench:campaigns-columns",
  requiredColumn: "name",
});

export type CaseListColumnId =
  | "title"
  | "status"
  | "severity"
  | "assignee"
  | "indicators"
  | "created";

export const CASE_LIST_COLUMNS = createWorkbenchColumnStore<CaseListColumnId>({
  order: ["title", "status", "severity", "assignee", "indicators", "created"],
  labels: {
    title: "Case",
    status: "Status",
    severity: "Severity",
    assignee: "Assignee",
    indicators: "Indicators",
    created: "Opened",
  },
  defaultVisible: ["title", "status", "severity", "assignee", "indicators", "created"],
  storageKey: "tg:workbench:cases-columns",
  requiredColumn: "title",
});

export type EventListColumnId = "summary" | "actor" | "kind" | "time" | "scope";

export const EVENT_LIST_COLUMNS = createWorkbenchColumnStore<EventListColumnId>({
  order: ["summary", "actor", "kind", "time", "scope"],
  labels: {
    summary: "Event",
    actor: "Actor",
    kind: "Kind",
    time: "When",
    scope: "Scope",
  },
  defaultVisible: ["summary", "actor", "kind", "time"],
  storageKey: "tg:workbench:events-columns",
  requiredColumn: "summary",
});

export type WatchlistListColumnId =
  | "name"
  | "description"
  | "source"
  | "matches"
  | "newMatches"
  | "unmatched"
  | "created";

export const WATCHLIST_LIST_COLUMNS = createWorkbenchColumnStore<WatchlistListColumnId>({
  order: ["name", "description", "source", "matches", "newMatches", "unmatched", "created"],
  labels: {
    name: "Watchlist",
    description: "Description",
    source: "Source",
    matches: "In inventory",
    newMatches: "New",
    unmatched: "Not observed",
    created: "Created",
  },
  defaultVisible: ["name", "description", "source", "matches", "newMatches", "created"],
  storageKey: "tg:workbench:watchlists-columns",
  requiredColumn: "name",
});
