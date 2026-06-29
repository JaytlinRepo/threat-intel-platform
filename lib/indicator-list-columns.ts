import { createWorkbenchColumnStore } from "./workbench-list-columns";

/** Indicator workbench shows a full page without in-table vertical scroll. */
export const INDICATOR_LIST_PAGE_SIZE = 20;

export type IndicatorListColumnId =
  | "value"
  | "type"
  | "country"
  | "source"
  | "decision"
  | "activity"
  | "evidence"
  | "observed"
  | "env_last_seen"
  | "internal"
  | "threat_groups"
  | "tags"
  | "score";

const LEGACY_COLUMN_IDS: Record<string, IndicatorListColumnId> = {
  state: "country",
};

function migrateStoredColumns(raw: unknown): unknown {
  if (!Array.isArray(raw)) return raw;
  return raw.map((item) =>
    typeof item === "string" && item in LEGACY_COLUMN_IDS ? LEGACY_COLUMN_IDS[item] : item
  );
}

const baseStore = createWorkbenchColumnStore<IndicatorListColumnId>({
  order: [
    "value",
    "type",
    "country",
    "source",
    "decision",
    "activity",
    "evidence",
    "observed",
    "env_last_seen",
    "internal",
    "threat_groups",
    "tags",
    "score",
  ],
  labels: {
    value: "Value",
    type: "Type",
    country: "Country",
    source: "Source",
    decision: "Decision",
    activity: "Activity",
    evidence: "Evidence",
    observed: "Submitted",
    env_last_seen: "Last in network",
    internal: "Internal",
    threat_groups: "Threat actors",
    tags: "Tags",
    score: "Score",
  },
  defaultVisible: ["value", "type", "country", "source", "env_last_seen", "score"],
  storageKey: "tg:workbench:indicator-columns:v5",
  requiredColumn: "value",
});

const LEGACY_STORAGE_KEYS = [
  "tg:workbench:indicator-columns:v4",
  "tg:workbench:indicator-columns:v3",
  "tg:workbench:indicator-columns:v2",
  "tg:workbench:indicator-columns",
] as const;

function insertColumnAfter(
  columns: IndicatorListColumnId[],
  column: IndicatorListColumnId,
  after: IndicatorListColumnId
): IndicatorListColumnId[] {
  if (columns.includes(column)) return columns;
  const idx = columns.indexOf(after);
  const next = [...columns];
  next.splice(idx >= 0 ? idx + 1 : next.length, 0, column);
  return next;
}

function loadVisibleColumns(): IndicatorListColumnId[] {
  if (typeof window === "undefined") return [...baseStore.defaultVisible];
  try {
    const stored = window.localStorage.getItem(baseStore.storageKey);
    if (stored) {
      return baseStore.normalize(migrateStoredColumns(JSON.parse(stored)));
    }

    for (const legacyKey of LEGACY_STORAGE_KEYS) {
      const legacy = window.localStorage.getItem(legacyKey);
      if (!legacy) continue;
      const migrated = baseStore.normalize(migrateStoredColumns(JSON.parse(legacy)));
      const withCountry = insertColumnAfter(migrated, "country", "type");
      const withDecision = insertColumnAfter(withCountry, "decision", "source");
      const withEnvSeen = insertColumnAfter(withDecision, "env_last_seen", "decision");
      window.localStorage.setItem(baseStore.storageKey, JSON.stringify(withEnvSeen));
      return withEnvSeen;
    }

    return [...baseStore.defaultVisible];
  } catch {
    return [...baseStore.defaultVisible];
  }
}

export const INDICATOR_LIST_COLUMNS = {
  ...baseStore,
  normalize: (raw: unknown): IndicatorListColumnId[] =>
    baseStore.normalize(migrateStoredColumns(raw)),
  load: loadVisibleColumns,
  save: (columns: IndicatorListColumnId[]): void => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(baseStore.storageKey, JSON.stringify(columns));
  },
};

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
