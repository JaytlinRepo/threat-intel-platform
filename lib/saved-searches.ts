import type { Indicator, SavedSearch, SearchScope, Watchlist } from "./types";
import type { StructuredQuery } from "./search-query";
import { refangIndicatorValue } from "./indicator-normalize";
import { renderQuery } from "./search-query";

export function visibleByScope<T extends { scope?: SearchScope; createdBy: string }>(
  items: T[],
  userId: string
): T[] {
  return items.filter((item) => {
    const scope = item.scope ?? "personal";
    return scope === "team" || item.createdBy === userId;
  });
}

export function isQueryWatchlist(watchlist: Watchlist): boolean {
  return Boolean(watchlist.query || watchlist.savedSearchId);
}

export function resolveWatchlistQuery(
  watchlist: Watchlist,
  savedSearches: SavedSearch[]
): StructuredQuery | null {
  if (watchlist.query) return toStructuredQuery(watchlist.query);
  if (watchlist.savedSearchId) {
    const saved = savedSearches.find((entry) => entry.id === watchlist.savedSearchId);
    if (saved) return toStructuredQuery(saved.query);
  }
  return null;
}

export function watchlistSummary(watchlist: Watchlist, savedSearches: SavedSearch[]): string {
  if (!isQueryWatchlist(watchlist)) {
    return `${watchlist.values.length} IOC value${watchlist.values.length === 1 ? "" : "s"}`;
  }
  if (watchlist.naturalLanguage?.trim()) return watchlist.naturalLanguage.trim();
  const structuredQuery = resolveWatchlistQuery(watchlist, savedSearches);
  if (structuredQuery) {
    const rendered = renderQuery(structuredQuery);
    if (rendered) return rendered;
  }
  const linked = watchlist.savedSearchId
    ? savedSearches.find((entry) => entry.id === watchlist.savedSearchId)?.name
    : undefined;
  return linked ? `Saved search: ${linked}` : "Structured query alert";
}

export function cloneQuery(q: StructuredQuery): SavedSearch["query"] {
  return {
    text: q.text,
    types: [...q.types],
    activities: [...q.activities],
    sourceCategories: [...q.sourceCategories],
    internalOnly: q.internalOnly,
    massScanner: q.massScanner,
    scoreMin: q.scoreMin,
    scoreMax: q.scoreMax,
    states: [...q.states],
    observedWithinDays: q.observedWithinDays,
    threatGroupIds: [...q.threatGroupIds],
    tags: [...q.tags],
    unboundTerms: [...q.unboundTerms],
  };
}

export function toStructuredQuery(q: SavedSearch["query"]): StructuredQuery {
  return {
    text: q.text,
    types: [...q.types],
    activities: [...q.activities],
    sourceCategories: [...q.sourceCategories],
    internalOnly: q.internalOnly,
    massScanner: q.massScanner,
    scoreMin: q.scoreMin,
    scoreMax: q.scoreMax,
    states: [...(q.states ?? [])],
    observedWithinDays: q.observedWithinDays,
    threatGroupIds: [...(q.threatGroupIds ?? [])],
    tags: [...(q.tags ?? [])],
    unboundTerms: [...q.unboundTerms],
  };
}

/** Build a /workbench/indicators URL that rehydrates this saved search. */
export function savedSearchHref(saved: SavedSearch): string {
  if (saved.naturalLanguage?.trim()) {
    return `/workbench/indicators?q=${encodeURIComponent(saved.naturalLanguage.trim())}`;
  }
  const rendered = renderQuery(toStructuredQuery(saved.query));
  if (rendered) {
    return `/workbench/indicators?q=${encodeURIComponent(rendered)}`;
  }
  return "/workbench/indicators";
}

export function normalizeWatchlistValue(value: string): string {
  return refangIndicatorValue(value)
    .toLowerCase()
    .replace(/^\s*https?:\/\//, "");
}

export function parseWatchlistInput(raw: string): string[] {
  const seen = new Set<string>();
  const values: string[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const cell = trimmed.includes(",") ? trimmed.split(",")[0].trim() : trimmed;
    const norm = normalizeWatchlistValue(cell);
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    values.push(cell.trim());
  }
  return values;
}

export function watchlistMatches(
  watchlist: Watchlist,
  indicators: Indicator[]
): Indicator[] {
  if (isQueryWatchlist(watchlist)) return [];
  const needles = new Set(watchlist.values.map(normalizeWatchlistValue));
  return indicators.filter((i) => needles.has(normalizeWatchlistValue(i.value)));
}

export function isQueryEmpty(q: SavedSearch["query"]): boolean {
  return (
    !q.text &&
    q.types.length === 0 &&
    q.activities.length === 0 &&
    q.sourceCategories.length === 0 &&
    !q.internalOnly &&
    q.massScanner === undefined &&
    q.scoreMin === undefined &&
    q.scoreMax === undefined &&
    (q.states?.length ?? 0) === 0 &&
    q.observedWithinDays === undefined
  );
}
