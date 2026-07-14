"use server";

import { requireLookupResearchSession } from "@/lib/ide/require-session";
import { isUnsafeArticleUrl } from "@/lib/agent/article-link";
import {
  FEED_LIBRARY_CATALOG,
  searchFeedLibraryCatalog,
} from "@/lib/ide/feed-library-catalog";
import type { ThreatIntelRssFeed } from "@/lib/feeds/threat-intel-rss-feeds";
import {
  discoverFeedsByPhrase,
  probeFeedOrDiscover,
  type FeedProbeResult,
} from "@/lib/server/feed-discover";
import {
  addCustomFeedToLibrary,
  getFeedLibraryState,
  removeCustomFeedFromLibrary,
  toggleFeedLibraryInclusion,
  type FeedLibraryState,
} from "@/lib/ide/feed-library-repository";

export type FeedLibraryCatalogRow = ThreatIntelRssFeed & {
  included: boolean;
  isCustom: boolean;
};

export async function ideGetFeedLibraryAction(): Promise<FeedLibraryState> {
  const { ctx } = await requireLookupResearchSession();
  return getFeedLibraryState(ctx.tenantId, ctx.userId);
}

export async function ideSearchFeedLibraryAction(
  query: string
): Promise<{ connected: boolean; feeds: FeedLibraryCatalogRow[] }> {
  const { ctx } = await requireLookupResearchSession();
  const state = await getFeedLibraryState(ctx.tenantId, ctx.userId);
  const included = new Set(state.includedFeedIds);
  const customIds = new Set(state.customFeeds.map((feed) => feed.id));
  const feeds = searchFeedLibraryCatalog(query, state.customFeeds).map((feed) => ({
    ...feed,
    included: included.has(feed.id),
    isCustom: customIds.has(feed.id) || (feed.tags ?? []).includes("custom"),
  }));
  return { connected: state.connected, feeds };
}

export async function ideToggleFeedLibraryFeedAction(
  feedId: string,
  include: boolean
): Promise<FeedLibraryState> {
  const { ctx } = await requireLookupResearchSession();
  return toggleFeedLibraryInclusion(ctx.tenantId, ctx.userId, feedId, include);
}

export async function ideProbeFeedUrlAction(rawUrl: string): Promise<FeedProbeResult> {
  await requireLookupResearchSession();
  return probeFeedOrDiscover(rawUrl);
}

export async function ideAddCustomFeedAction(
  feed: ThreatIntelRssFeed
): Promise<{ ok: true; state: FeedLibraryState } | { ok: false; message: string }> {
  const { ctx } = await requireLookupResearchSession();
  try {
    // Re-validate URL shape quickly; full fetch already happened in probe.
    if (!feed.id || !feed.url || !feed.label || !/^https?:\/\//i.test(feed.url)) {
      return { ok: false, message: "Invalid feed." };
    }
    if (isUnsafeArticleUrl(feed.url)) {
      return { ok: false, message: "That URL is not allowed." };
    }
    const state = await addCustomFeedToLibrary(ctx.tenantId, ctx.userId, feed, {
      include: true,
    });
    if (!state.connected) {
      return { ok: false, message: "Connect Feed library first." };
    }
    return { ok: true, state };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Could not save that feed.",
    };
  }
}

export async function ideRemoveCustomFeedAction(feedId: string): Promise<FeedLibraryState> {
  const { ctx } = await requireLookupResearchSession();
  return removeCustomFeedFromLibrary(ctx.tenantId, ctx.userId, feedId);
}

export async function ideDiscoverFeedsByPhraseAction(phrase: string): Promise<
  | {
      ok: true;
      candidates: Array<ThreatIntelRssFeed & { source: "catalog" | "web" }>;
      liveSearchUsed: boolean;
      message: string;
    }
  | { ok: false; message: string }
> {
  const { ctx } = await requireLookupResearchSession();
  const state = await getFeedLibraryState(ctx.tenantId, ctx.userId);
  if (!state.connected) {
    return { ok: false, message: "Connect Feed library first." };
  }
  return discoverFeedsByPhrase(phrase, {
    catalogFeeds: [...FEED_LIBRARY_CATALOG, ...state.customFeeds],
  });
}
