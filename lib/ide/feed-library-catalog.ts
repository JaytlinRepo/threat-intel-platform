/**
 * Searchable RSS catalog for the Lookup Feed library connector.
 * Presentation-only — users include feeds; the agent cites matching articles.
 */

import { isUnsafeArticleUrl } from "@/lib/agent/article-link";
import {
  THREAT_INTEL_RSS_FEEDS,
  type ThreatIntelRssFeed,
} from "@/lib/feeds/threat-intel-rss-feeds";

/** Extra public feeds users can opt into (not auto-pulled until included). */
const OPTIONAL_FEED_LIBRARY: readonly ThreatIntelRssFeed[] = [
  {
    id: "bleepingcomputer",
    label: "BleepingComputer",
    url: "https://www.bleepingcomputer.com/feed/",
    tags: ["news", "malware"],
  },
  {
    id: "the_hacker_news",
    label: "The Hacker News",
    url: "https://feeds.feedburner.com/TheHackersNews",
    tags: ["news", "apt"],
  },
  {
    id: "schneier",
    label: "Schneier on Security",
    url: "https://www.schneier.com/feed/atom/",
    tags: ["blog", "analysis"],
  },
  {
    id: "securelist",
    label: "Securelist (Kaspersky)",
    url: "https://securelist.com/feed/",
    tags: ["vendor", "malware", "apt"],
  },
  {
    id: "talos",
    label: "Cisco Talos",
    url: "https://blog.talosintelligence.com/rss/",
    tags: ["vendor", "malware"],
  },
  {
    id: "sophos_news",
    label: "Sophos News",
    url: "https://news.sophos.com/en-us/feed/",
    tags: ["vendor", "news"],
  },
  {
    id: "abuse_ch",
    label: "abuse.ch",
    url: "https://abuse.ch/rss.xml",
    tags: ["malware", "ioc"],
  },
];

function dedupeFeeds(feeds: readonly ThreatIntelRssFeed[]): ThreatIntelRssFeed[] {
  const seen = new Set<string>();
  const out: ThreatIntelRssFeed[] = [];
  for (const feed of feeds) {
    if (seen.has(feed.id) || seen.has(feed.url)) continue;
    seen.add(feed.id);
    seen.add(feed.url);
    out.push(feed);
  }
  return out;
}

/** Full searchable library (platform defaults + optional). */
export const FEED_LIBRARY_CATALOG: readonly ThreatIntelRssFeed[] = dedupeFeeds([
  ...THREAT_INTEL_RSS_FEEDS,
  ...OPTIONAL_FEED_LIBRARY,
]);

export function findFeedLibraryEntry(
  feedId: string,
  customFeeds: readonly ThreatIntelRssFeed[] = []
): ThreatIntelRssFeed | undefined {
  return (
    FEED_LIBRARY_CATALOG.find((feed) => feed.id === feedId) ??
    customFeeds.find((feed) => feed.id === feedId)
  );
}

export function resolveIncludedFeeds(
  includedFeedIds: readonly string[],
  customFeeds: readonly ThreatIntelRssFeed[] = []
): ThreatIntelRssFeed[] {
  const feeds: ThreatIntelRssFeed[] = [];
  const seen = new Set<string>();
  for (const id of includedFeedIds) {
    const feed = findFeedLibraryEntry(id, customFeeds);
    if (!feed || seen.has(feed.id) || seen.has(feed.url)) continue;
    // Defense in depth — never pull private/metadata hosts even if persisted.
    if (isUnsafeArticleUrl(feed.url)) continue;
    seen.add(feed.id);
    seen.add(feed.url);
    feeds.push(feed);
  }
  return feeds;
}

/** Score catalog rows for a free-text phrase (token overlap on label/tags/host). */
export function scoreFeedLibraryCatalogMatch(
  feed: ThreatIntelRssFeed,
  query: string
): number {
  const tokens = query
    .trim()
    .toLowerCase()
    .split(/[^a-z0-9]+/i)
    .map((token) => token.trim())
    .filter((token) => token.length >= 2);
  if (tokens.length === 0) return 0;

  const host = (() => {
    try {
      return new URL(feed.url).hostname.toLowerCase();
    } catch {
      return "";
    }
  })();
  const haystack = [feed.id, feed.label, host, ...(feed.tags ?? [])]
    .join(" ")
    .toLowerCase();

  let score = 0;
  for (const token of tokens) {
    if (haystack.includes(token)) score += 2;
    if (feed.label.toLowerCase().includes(token)) score += 1;
    if ((feed.tags ?? []).some((tag) => tag.toLowerCase().includes(token))) score += 1;
  }
  return score;
}

/** Case-insensitive match on label, id, tags, and host (catalog + custom). */
export function searchFeedLibraryCatalog(
  query: string,
  customFeeds: readonly ThreatIntelRssFeed[] = []
): ThreatIntelRssFeed[] {
  const trimmed = query.trim().toLowerCase();
  const catalog = dedupeFeeds([...FEED_LIBRARY_CATALOG, ...customFeeds]);
  if (!trimmed) return catalog;

  // Exact substring first, then token overlap (e.g. "ransomware news").
  if (trimmed.includes(" ") || !catalog.some((feed) => feedHaystack(feed).includes(trimmed))) {
    const ranked = catalog
      .map((feed) => ({ feed, score: scoreFeedLibraryCatalogMatch(feed, trimmed) }))
      .filter((row) => row.score > 0)
      .sort((a, b) => b.score - a.score);
    if (ranked.length > 0) return ranked.map((row) => row.feed);
  }

  return catalog.filter((feed) => feedHaystack(feed).includes(trimmed));
}

function feedHaystack(feed: ThreatIntelRssFeed): string {
  const host = (() => {
    try {
      return new URL(feed.url).hostname.toLowerCase();
    } catch {
      return "";
    }
  })();
  return [feed.id, feed.label, host, ...(feed.tags ?? [])].join(" ").toLowerCase();
}
