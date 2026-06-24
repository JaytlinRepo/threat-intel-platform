import type { ActivityClass, IndicatorType, SourceCategory, IndicatorState } from "@/lib/types";
import {
  EMPTY_QUERY,
  type InterpretationResult,
  type StructuredQuery,
} from "@/lib/search-query";

export const INDICATOR_FACET_TYPES: IndicatorType[] = [
  "ip",
  "domain",
  "url",
  "hash_sha256",
  "hash_md5",
  "email",
];

export const INDICATOR_FACET_ACTIVITIES: ActivityClass[] = [
  "c2",
  "scanning",
  "phishing_infrastructure",
  "credential_harvesting",
  "malware_distribution",
  "exploit_kit",
  "lateral_movement",
  "exfiltration",
];

export const INDICATOR_SOURCE_CATEGORIES: SourceCategory[] = [
  "internal",
  "feed",
  "partner",
  "open_source",
];

export type IndicatorFacetHandlers = {
  toggleType: (t: IndicatorType) => void;
  toggleActivity: (a: ActivityClass) => void;
  toggleSourceCat: (c: SourceCategory) => void;
  setInternalOnly: (v: boolean) => void;
  setScoreMin: (v?: number) => void;
  clearScores: () => void;
  setMassScanner: (v?: boolean) => void;
  setObservedWithinDays: (v?: number) => void;
  toggleState: (st: IndicatorState) => void;
  clearAll: () => void;
};

export type IndicatorQueryState = {
  query: StructuredQuery;
  interpretation: InterpretationResult | null;
  effectiveInterpretation: InterpretationResult | null;
  searchMode: boolean;
  typingQ: string;
  urlQ: string;
  handlers: IndicatorFacetHandlers;
  setInterpretation: (value: InterpretationResult | null) => void;
  commitQuery: (updater: StructuredQuery | ((q: StructuredQuery) => StructuredQuery)) => void;
  loadSavedSearch: (id: string) => void;
  clearQueryDraft: () => void;
};

export { EMPTY_QUERY };
