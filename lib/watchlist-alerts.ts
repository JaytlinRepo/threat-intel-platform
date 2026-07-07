import { computeIndicatorVerdict } from "@/lib/indicator-verdict";
import {
  isQueryWatchlist,
  resolveWatchlistQuery,
  visibleByScope,
  watchlistMatches,
} from "@/lib/saved-searches";
import { executeQuery } from "@/lib/search-query";
import type { Evidence, Indicator, SavedSearch, Source, Watchlist } from "@/lib/types";

export type WatchlistQueueHit = {
  watchlistId: string;
  watchlistName: string;
  indicator: Indicator;
  isNew: boolean;
};

export function watchlistQueryMatches(
  watchlist: Watchlist,
  indicators: Indicator[],
  evidence: Evidence[],
  sources: Record<string, Source>,
  savedSearches: SavedSearch[]
): Indicator[] {
  if (!isQueryWatchlist(watchlist)) {
    return watchlistMatches(watchlist, indicators);
  }

  const structuredQuery = resolveWatchlistQuery(watchlist, savedSearches);
  if (!structuredQuery) return [];

  let matches = executeQuery(structuredQuery, indicators, evidence, sources);
  if (watchlist.matchThresholdScore !== undefined) {
    const floor = watchlist.matchThresholdScore;
    matches = matches.filter((indicator) => {
      const indicatorEvidence = evidence.filter(
        (entry) => entry.subjectId === indicator.id && entry.subjectKind === "indicator"
      );
      return computeIndicatorVerdict(indicator, indicatorEvidence, sources).score >= floor;
    });
  }
  return matches;
}

export function watchlistNewMatches(
  watchlist: Watchlist,
  indicators: Indicator[],
  evidence: Evidence[],
  sources: Record<string, Source>,
  savedSearches: SavedSearch[]
): Indicator[] {
  const watermark = watchlist.lastAcknowledgedAt ?? watchlist.createdAt;
  const cutoff = new Date(watermark).getTime();
  return watchlistQueryMatches(watchlist, indicators, evidence, sources, savedSearches).filter(
    (indicator) => new Date(indicator.createdAt).getTime() > cutoff
  );
}

export function collectWatchlistQueueHits(input: {
  watchlists: Watchlist[];
  savedSearches: SavedSearch[];
  indicators: Indicator[];
  evidence: Evidence[];
  sources: Record<string, Source>;
  userId: string;
  newOnly?: boolean;
}): WatchlistQueueHit[] {
  const visible = visibleByScope(input.watchlists, input.userId).filter(isQueryWatchlist);
  const hits: WatchlistQueueHit[] = [];
  const seen = new Set<string>();

  for (const watchlist of visible) {
    const matches = input.newOnly
      ? watchlistNewMatches(
          watchlist,
          input.indicators,
          input.evidence,
          input.sources,
          input.savedSearches
        )
      : watchlistQueryMatches(
          watchlist,
          input.indicators,
          input.evidence,
          input.sources,
          input.savedSearches
        );

    for (const indicator of matches) {
      const key = `${watchlist.id}:${indicator.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      hits.push({
        watchlistId: watchlist.id,
        watchlistName: watchlist.name,
        indicator,
        isNew: watchlistNewMatches(
          watchlist,
          [indicator],
          input.evidence,
          input.sources,
          input.savedSearches
        ).some((match) => match.id === indicator.id),
      });
    }
  }

  return hits.sort(
    (a, b) => new Date(b.indicator.createdAt).getTime() - new Date(a.indicator.createdAt).getTime()
  );
}
