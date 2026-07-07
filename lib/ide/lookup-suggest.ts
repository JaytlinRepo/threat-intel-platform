// Prefix suggestions for IDE lookup — merges user history with the shared
// vendor enrichment cache. Read-only; never bills lookup quota.

import { refangIndicatorValue } from "@/lib/indicator-normalize";
import { activeSuggestPrefix, lookupSegmentAlreadyPresent } from "./lookup-search-input";
import type { IndicatorType } from "@/lib/types";

export interface LookupSuggestion {
  value: string;
  indicatorType: IndicatorType;
}

export const LOOKUP_SUGGEST_MIN_PREFIX = 1;
export const LOOKUP_SUGGEST_LIMIT = 8;
export const LOOKUP_SUGGEST_DEBOUNCE_MS = 200;

export function normalizeLookupSearchPrefix(raw: string): string {
  return refangIndicatorValue(raw).trim().toLowerCase();
}

export function canSuggestLookupPrefix(raw: string): boolean {
  const trimmed = activeSuggestPrefix(raw).trim();
  if (trimmed.length < LOOKUP_SUGGEST_MIN_PREFIX) return false;
  return true;
}

export function filterHistoryForSuggest(
  history: Array<{
    normalizedValue: string;
    indicatorType: IndicatorType;
    value: string;
  }>,
  prefix: string,
  limit: number
): LookupSuggestion[] {
  const needle = normalizeLookupSearchPrefix(prefix);
  if (needle.length < LOOKUP_SUGGEST_MIN_PREFIX) return [];

  const out: LookupSuggestion[] = [];
  const seen = new Set<string>();

  for (const row of history) {
    const normalized = row.normalizedValue.toLowerCase();
    if (!normalized.includes(needle)) continue;
    const key = `${row.indicatorType}:${normalized}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      value: row.normalizedValue,
      indicatorType: row.indicatorType,
    });
    if (out.length >= limit) break;
  }

  return out;
}

export function excludeSelectedLookupSuggestions(
  suggestions: LookupSuggestion[],
  selectedSegments: string[]
): LookupSuggestion[] {
  if (selectedSegments.length === 0) return suggestions;
  return suggestions.filter(
    (suggestion) => !lookupSegmentAlreadyPresent(suggestion.value, selectedSegments)
  );
}

export function mergeLookupSuggestions(input: {
  history: LookupSuggestion[];
  enrichmentCache: LookupSuggestion[];
  limit?: number;
}): LookupSuggestion[] {
  const limit = input.limit ?? LOOKUP_SUGGEST_LIMIT;
  const merged: LookupSuggestion[] = [];
  const seen = new Set<string>();

  for (const suggestion of [...input.history, ...input.enrichmentCache]) {
    const key = `${suggestion.indicatorType}:${suggestion.value.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(suggestion);
    if (merged.length >= limit) break;
  }

  return merged;
}

export function enrichmentCacheSuggestions(
  rows: Array<{ indicatorType: IndicatorType; indicatorValue: string }>,
  limit = LOOKUP_SUGGEST_LIMIT
): LookupSuggestion[] {
  return mergeLookupSuggestions({
    history: [],
    enrichmentCache: rows.map((row) => ({
      value: row.indicatorValue,
      indicatorType: row.indicatorType,
    })),
    limit,
  });
}
