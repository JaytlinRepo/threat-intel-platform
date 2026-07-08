/**
 * Curated threat-intel RSS/Atom for agent article citations.
 * Presentation only — titles, permalinks, snippets from allowlisted feeds.
 */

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
const FETCH_TIMEOUT_MS = 3_000;
const MAX_RESULTS = 5;
const MIN_SCORE = 2;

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
    url: "https://www.mandiant.com/resources/blog/rss.xml",
    tags: ["vendor", "apt"],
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
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!response.ok) {
      return cached?.items ?? [];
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

export function scoreThreatIntelRssItem(
  item: ThreatIntelRssItem,
  tokens: string[],
  iocs: string[]
): number {
  const haystack = `${item.title} ${item.summary}`.toLowerCase();
  let score = 0;

  for (const ioc of iocs) {
    if (haystack.includes(ioc.toLowerCase())) score += 8;
  }

  for (const token of tokens) {
    if (haystack.includes(token)) score += 1;
  }

  return score;
}

export function matchThreatIntelRssItems(
  items: ThreatIntelRssItem[],
  query: string,
  limit = MAX_RESULTS
): ThreatIntelRssCitation[] {
  const { tokens, iocs } = tokenizeThreatIntelRssQuery(query);
  if (tokens.length === 0 && iocs.length === 0) return [];

  const ranked = items
    .map((item) => ({
      item,
      score: scoreThreatIntelRssItem(item, tokens, iocs),
    }))
    .filter((row) => row.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  return ranked.map(({ item }) => ({
    title: `${item.feedLabel} · ${item.title}`,
    url: item.url,
    snippet: item.summary || `Article from ${item.feedLabel} — verify before acting.`,
  }));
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
  }
): Promise<ThreatIntelRssCitation[]> {
  if (!isThreatIntelRssEnabled()) return [];

  const trimmed = query.trim();
  if (!trimmed) return [];

  const fetchImpl = options?.fetchImpl ?? fetch;
  const feeds = options?.feeds ?? THREAT_INTEL_RSS_FEEDS;

  const batches = await Promise.all(feeds.map((feed) => fetchFeedItems(feed, fetchImpl)));
  const items = batches.flat();
  return matchThreatIntelRssItems(items, trimmed, MAX_RESULTS);
}
