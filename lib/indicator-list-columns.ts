import { createWorkbenchColumnStore } from "./workbench-list-columns";

export type IndicatorListColumnId =
  | "value"
  | "type"
  | "state"
  | "source"
  | "activity"
  | "evidence"
  | "observed"
  | "internal"
  | "threat_groups"
  | "tags"
  | "score";

export const INDICATOR_LIST_COLUMNS = createWorkbenchColumnStore<IndicatorListColumnId>({
  order: [
    "value",
    "type",
    "state",
    "source",
    "activity",
    "evidence",
    "observed",
    "internal",
    "threat_groups",
    "tags",
    "score",
  ],
  labels: {
    value: "Value",
    type: "Type",
    state: "State",
    source: "Source",
    activity: "Activity",
    evidence: "Evidence",
    observed: "Observed",
    internal: "Internal",
    threat_groups: "Threat actors",
    tags: "Tags",
    score: "Score",
  },
  defaultVisible: ["value", "type", "state", "source", "observed", "score"],
  storageKey: "tg:workbench:indicator-columns",
  requiredColumn: "value",
});

export const INDICATOR_LIST_COLUMN_ORDER = INDICATOR_LIST_COLUMNS.order;
export const INDICATOR_LIST_COLUMN_LABELS = INDICATOR_LIST_COLUMNS.labels;
export const INDICATOR_LIST_DEFAULT_VISIBLE = INDICATOR_LIST_COLUMNS.defaultVisible;
export const INDICATOR_LIST_COLUMNS_STORAGE_KEY = INDICATOR_LIST_COLUMNS.storageKey;

export const isIndicatorListColumnId = INDICATOR_LIST_COLUMNS.isColumnId;
export const normalizeVisibleColumns = INDICATOR_LIST_COLUMNS.normalize;
export const loadIndicatorListColumns = INDICATOR_LIST_COLUMNS.load;
export const saveIndicatorListColumns = INDICATOR_LIST_COLUMNS.save;
export const toggleIndicatorListColumn = INDICATOR_LIST_COLUMNS.toggle;
export const moveIndicatorListColumn = INDICATOR_LIST_COLUMNS.move;
