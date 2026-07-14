/**
 * Curated threat-intel RSS/Atom for agent article citations.
 * Presentation only — titles, permalinks, snippets from allowlisted feeds.
 */

import { isUnsafeArticleUrl } from "@/lib/agent/article-link";


export type ThreatIntelRssCitation = {
  title: string;
  url: string;
  snippet: string;
};

export type ThreatIntelRssFeed = {
  id: string;
  label: string;
  url: string;
  tags?: string[];
};

export type ThreatIntelRssItem = {
  feedId: string;
  feedLabel: string;
  title: string;
  url: string;
  summary: string;
  publishedAt?: string;
};

const CACHE_TTL_MS = 20 * 60 * 1000;
const FETCH_TIMEOUT_MS = 8_000;
const MAX_RESULTS = 5;
/** Cap when the analyst asks for N articles from a named feed. */
const MAX_BROWSE_RESULTS = 10;
const MIN_SCORE = 2;
/** Floor score when the query names this feed (browse / pull-from-feed). */
const FEED_MENTION_SCORE = 5;

const FEED_BROWSE_INTENT_RE =
  /\b(pull|latest|recent|from|feed|feeds|blog|blogs|articles?|news|posts?)\b/i;
const REQUESTED_COUNT_RE = /\b(\d{1,2})\s+(?:articles?|posts?|items?|stories|blogs?)\b/i;

/** Allowlisted public threat-intel / security news feeds (≤10). */
export const THREAT_INTEL_RSS_FEEDS: readonly ThreatIntelRssFeed[] = [
  {
    id: "cisa_advisories",
    label: "CISA Advisories",
    url: "https://www.cisa.gov/cybersecurity-advisories/all.xml",
    tags: ["advisory", "cisa", "government"],
  },
  {
    id: "cisa_news",
    label: "CISA News",
    url: "https://www.cisa.gov/news.xml",
    tags: ["news", "cisa"],
  },
  {
    id: "krebs",
    label: "Krebs on Security",
    url: "https://krebsonsecurity.com/feed/",
    tags: ["blog", "investigative"],
  },
  {
    id: "msrc",
    label: "Microsoft Security",
    url: "https://api.msrc.microsoft.com/update-guide/rss",
    tags: ["vendor", "microsoft", "patch"],
  },
  {
    id: "google_tag",
    label: "Google TAG",
    url: "https://blog.google/threat-analysis-group/rss/",
    tags: ["apt", "tag", "google"],
  },
  {
    id: "unit42",
    label: "Unit 42",
    url: "https://unit42.paloaltonetworks.com/feed/",
    tags: ["vendor", "malware", "apt"],
  },
  {
    id: "mandiant",
    label: "Mandiant",
    // Legacy mandiant.com/blog/rss.xml 301s to a consulting landing page (no feed).
    // Google Cloud hosts Mandiant/GTIG threat-intel posts here.
    url: "https://cloudblog.withgoogle.com/topics/threat-intelligence/rss/",
    tags: ["vendor", "apt", "gtig"],
  },
  {
    id: "recorded_future",
    label: "Recorded Future",
    url: "https://www.recordedfuture.com/feed",
    tags: ["vendor", "intel"],
  },
] as const;

const STOP_WORDS = new Set([
  "a",
  "an",
  "the",
  "and",
  "or",
  "to",
  "of",
  "for",
  "in",
  "on",
  "at",
  "is",
  "are",
  "was",
  "were",
  "be",
  "been",
  "this",
  "that",
  "with",
  "from",
  "any",
  "there",
  "related",
  "about",
  "into",
  "your",
  "our",
  "their",
  "have",
  "has",
  "had",
  "do",
  "does",
  "did",
  "what",
  "who",
  "how",
  "when",
  "where",
  "which",
  "will",
  "can",
  "could",
  "should",
  "would",
  "document",
  "documents",
  "article",
  "articles",
  "indicator",
  "indicators",
  "ioc",
  "threat",
  "intelligence",
  "report",
  "reports",
  "search",
  "look",
  "find",
  "show",
  "tell",
  "me",
  "please",
]);

const IP_RE = /\b(?:\d{1,3}\.){3}\d{1,3}\b/;
const CVE_RE = /\bCVE-\d{4}-\d+\b/i;
const HASH_RE = /\b[a-fA-F0-9]{32,64}\b/;
const DOMAIN_RE = /\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}\b/i;

type FeedCacheEntry = {
  fetchedAt: number;
  items: ThreatIntelRssItem[];
};

const feedCache = new Map<string, FeedCacheEntry>();

/** Test / ops — clear in-memory feed cache. */
export function clearThreatIntelRssCache(): void {
  feedCache.clear();
}

export function isThreatIntelRssEnabled(): boolean {
  return process.env.THREAT_INTEL_RSS_ENABLED !== "0";
}

function decodeXmlEntities(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function firstTagContent(block: string, tagNames: string[]): string {
  for (const tag of tagNames) {
    const cdata = block.match(
      new RegExp(`<${tag}[^>]*>\\s*<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>\\s*</${tag}>`, "i")
    );
    if (cdata?.[1]) return decodeXmlEntities(cdata[1]);

    const plain = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
    if (plain?.[1]) return decodeXmlEntities(plain[1]);
  }
  return "";
}

function firstLinkHref(block: string): string {
  const atomHref = block.match(/<link[^>]+href=["']([^"']+)["'][^>]*>/i);
  if (atomHref?.[1]) return atomHref[1].trim();

  const rssLink = firstTagContent(block, ["link", "guid"]);
  if (rssLink.startsWith("http")) return rssLink;

  return rssLink;
}

function parseFeedItems(xml: string, feed: ThreatIntelRssFeed): ThreatIntelRssItem[] {
  const items: ThreatIntelRssItem[] = [];
  const entryBlocks = [
    ...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi),
    ...xml.matchAll(/<entry\b[^>]*>([\s\S]*?)<\/entry>/gi),
  ];

  for (const match of entryBlocks) {
    const block = match[1] ?? "";
    const title = firstTagContent(block, ["title"]);
    const url = firstLinkHref(block);
    if (!title || !url.startsWith("http")) continue;

    const summary = firstTagContent(block, [
      "description",
      "summary",
      "content:encoded",
      "content",
    ]).slice(0, 280);
    const publishedAt =
      firstTagContent(block, ["pubDate", "published", "updated", "dc:date"]) || undefined;

    items.push({
      feedId: feed.id,
      feedLabel: feed.label,
      title,
      url,
      summary,
      publishedAt,
    });
  }

  return items;
}

async function fetchFeedItems(
  feed: ThreatIntelRssFeed,
  fetchImpl: typeof fetch
): Promise<ThreatIntelRssItem[]> {
  if (isUnsafeArticleUrl(feed.url)) {
    return [];
  }

  const cached = feedCache.get(feed.id);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.items;
  }

  try {
    const response = await fetchImpl(feed.url, {
      headers: {
        Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, */*",
        "User-Agent": "IntellescopeThreatIntelRss/1.0",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!response.ok) {
      return cached?.items ?? [];
    }
    // Mock/fetch polyfills may omit response.url — only reject when a final URL is present and unsafe.
    if (response.url && isUnsafeArticleUrl(response.url)) {
      return [];
    }
    const xml = await response.text();
    const items = parseFeedItems(xml, feed);
    feedCache.set(feed.id, { fetchedAt: Date.now(), items });
    return items;
  } catch {
    return cached?.items ?? [];
  }
}

export function tokenizeThreatIntelRssQuery(query: string): {
  tokens: string[];
  iocs: string[];
} {
  const iocs: string[] = [];
  const ip = query.match(IP_RE)?.[0];
  if (ip) iocs.push(ip.toLowerCase());
  const cve = query.match(CVE_RE)?.[0];
  if (cve) iocs.push(cve.toUpperCase());
  const hash = query.match(HASH_RE)?.[0];
  if (hash) iocs.push(hash.toLowerCase());
  const domain = query.match(DOMAIN_RE)?.[0];
  if (domain && !ip) iocs.push(domain.toLowerCase());

  const tokens = query
    .toLowerCase()
    .replace(/[^\p{L}\p{N}.\-_]+/gu, " ")
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length >= 3 && !STOP_WORDS.has(token));

  return { tokens: [...new Set(tokens)], iocs: [...new Set(iocs)] };
}

/** How many articles the analyst asked for (capped). */
export function parseRequestedArticleCount(query: string): number | null {
  const match = query.match(REQUESTED_COUNT_RE);
  if (!match?.[1]) return null;
  const count = Number.parseInt(match[1], 10);
  if (!Number.isFinite(count) || count < 1) return null;
  return Math.min(count, MAX_BROWSE_RESULTS);
}

export function isFeedBrowseIntent(query: string): boolean {
  return FEED_BROWSE_INTENT_RE.test(query);
}

/**
 * Alternate phrasings / typos that should resolve to a catalog feed id.
 * Checked as whole phrases inside the normalized query (spaces padded).
 */
const FEED_QUERY_ALIASES: Readonly<Record<string, readonly string[]>> = {
  recorded_future: ["recorded future", "record future", "recordedfuture"],
  unit42: ["unit 42", "unit42", "palo alto unit 42"],
  mandiant: ["google mandiant", "gtig"],
  cisa_advisories: ["cisa advisory", "cisa advisories"],
  krebs: ["krebs on security", "krebsonsecurity"],
};

/**
 * Feed ids whose label/id appear in the query (e.g. "mandiant feed" → mandiant).
 * Longer labels win first so "CISA Advisories" beats a bare "cisa" collision.
 * Aliases cover common shortenings / typos ("record future" → recorded_future).
 */
export function matchFeedsMentionedInQuery(
  query: string,
  feeds: ReadonlyArray<Pick<ThreatIntelRssFeed, "id" | "label">>
): string[] {
  const normalized = ` ${query.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
  const ranked = [...feeds].sort((a, b) => b.label.length - a.label.length);
  const mentioned: string[] = [];
  const seen = new Set<string>();

  for (const feed of ranked) {
    const label = feed.label.toLowerCase().trim();
    const idSlug = feed.id.toLowerCase().replace(/_/g, " ");
    const idRaw = feed.id.toLowerCase();
    const aliases = FEED_QUERY_ALIASES[feed.id] ?? [];
    const needles = [label, idSlug, idRaw, ...aliases].filter((needle) => needle.length >= 3);
    const hit = needles.some((needle) => {
      const padded = ` ${needle.replace(/[^a-z0-9]+/g, " ").trim()} `;
      return padded.length >= 5 && normalized.includes(padded);
    });
    if (!hit || seen.has(feed.id)) continue;
    seen.add(feed.id);
    mentioned.push(feed.id);
  }

  return mentioned;
}

function sortItemsByRecency(items: ThreatIntelRssItem[]): ThreatIntelRssItem[] {
  return [...items].sort((a, b) => {
    const timeA = a.publishedAt ? Date.parse(a.publishedAt) : NaN;
    const timeB = b.publishedAt ? Date.parse(b.publishedAt) : NaN;
    const hasA = Number.isFinite(timeA);
    const hasB = Number.isFinite(timeB);
    if (hasA && hasB) return timeB - timeA;
    if (hasA) return -1;
    if (hasB) return 1;
    return 0;
  });
}

function toRssCitation(item: ThreatIntelRssItem): ThreatIntelRssCitation {
  return {
    title: `${item.feedLabel} · ${item.title}`,
    url: item.url,
    snippet: item.summary || `Article from ${item.feedLabel} — verify before acting.`,
  };
}

export function scoreThreatIntelRssItem(
  item: ThreatIntelRssItem,
  tokens: string[],
  iocs: string[],
  mentionedFeedIds: ReadonlySet<string> = new Set()
): number {
  const haystack = `${item.title} ${item.summary}`.toLowerCase();
  let score = 0;

  if (mentionedFeedIds.has(item.feedId)) {
    score += FEED_MENTION_SCORE;
  }

  for (const ioc of iocs) {
    if (haystack.includes(ioc.toLowerCase())) score += 8;
  }

  for (const token of tokens) {
    // Feed name tokens are handled via mentionedFeedIds — don't require them in headlines.
    if (mentionedFeedIds.has(item.feedId) && tokenMatchesFeed(token, item)) continue;
    if (haystack.includes(token)) score += 1;
  }

  return score;
}

function tokenMatchesFeed(token: string, item: ThreatIntelRssItem): boolean {
  const label = item.feedLabel.toLowerCase();
  const id = item.feedId.toLowerCase().replace(/_/g, " ");
  return label.includes(token) || id.includes(token) || token === item.feedId.toLowerCase();
}

export function matchThreatIntelRssItems(
  items: ThreatIntelRssItem[],
  query: string,
  limit = MAX_RESULTS
): ThreatIntelRssCitation[] {
  const { tokens, iocs } = tokenizeThreatIntelRssQuery(query);
  const feedsInItems = [
    ...new Map(
      items.map((item) => [item.feedId, { id: item.feedId, label: item.feedLabel }] as const)
    ).values(),
  ];
  const mentionedIds = matchFeedsMentionedInQuery(query, feedsInItems);
  const mentionedFeedIds = new Set(mentionedIds);
  const browseLimit = Math.min(
    Math.max(limit, parseRequestedArticleCount(query) ?? limit),
    MAX_BROWSE_RESULTS
  );

  // "pull N articles from Mandiant feed" — return recent items even when
  // headlines don't contain the vendor name (they usually don't).
  if (mentionedIds.length > 0 && isFeedBrowseIntent(query)) {
    const fromFeeds = sortItemsByRecency(
      items.filter((item) => mentionedFeedIds.has(item.feedId))
    );
    if (fromFeeds.length > 0) {
      return fromFeeds.slice(0, browseLimit).map(toRssCitation);
    }
  }

  if (tokens.length === 0 && iocs.length === 0 && mentionedIds.length === 0) return [];

  const ranked = items
    .map((item) => ({
      item,
      score: scoreThreatIntelRssItem(item, tokens, iocs, mentionedFeedIds),
    }))
    .filter((row) => row.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score)
    .slice(0, browseLimit);

  return ranked.map(({ item }) => toRssCitation(item));
}

/** Parse RSS/Atom XML into items (exported for fixture tests). */
export function parseThreatIntelRssXml(xml: string, feed: ThreatIntelRssFeed): ThreatIntelRssItem[] {
  return parseFeedItems(xml, feed);
}

/**
 * Pull allowlisted feeds (cached), score against the query, return citation hits.
 * Failures per feed are swallowed — empty array when nothing matches.
 */
export async function searchThreatIntelRss(
  query: string,
  options?: {
    fetchImpl?: typeof fetch;
    feeds?: readonly ThreatIntelRssFeed[];
    limit?: number;
  }
): Promise<ThreatIntelRssCitation[]> {
  if (!isThreatIntelRssEnabled()) return [];

  const trimmed = query.trim();
  if (!trimmed) return [];

  const fetchImpl = options?.fetchImpl ?? fetch;
  const feeds = options?.feeds ?? THREAT_INTEL_RSS_FEEDS;
  const limit = options?.limit ?? parseRequestedArticleCount(trimmed) ?? MAX_RESULTS;

  const batches = await Promise.all(feeds.map((feed) => fetchFeedItems(feed, fetchImpl)));
  const items = batches.flat();
  return matchThreatIntelRssItems(items, trimmed, limit);
}
