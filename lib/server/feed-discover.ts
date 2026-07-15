/**
 * Validate pasted RSS/Atom URLs and discover feeds from a site page.
 * Presentation/catalog only — citations stay analyst-verified.
 *
 * Network: HTML page discovery uses Tavily extract. Direct feed-shaped URLs
 * (/feed, /rss, .xml, …) use SSRF-safe GET so RSS/Atom XML survives — Tavily
 * often returns markdown and loses the feed document.
 */

import { createHash } from "node:crypto";
import { isUnsafeArticleUrl } from "@/lib/agent/article-link";
import {
  FEED_LIBRARY_CATALOG,
  scoreFeedLibraryCatalogMatch,
} from "@/lib/ide/feed-library-catalog";
import {
  parseThreatIntelRssXml,
} from "@/lib/server/threat-intel-rss";
import type { ThreatIntelRssFeed } from "@/lib/feeds/threat-intel-rss-feeds";
import { safePublicGet } from "@/lib/server/safe-public-fetch";
import { extractViaTavily } from "@/lib/server/tavily-extract";

const FETCH_TIMEOUT_MS = 8_000;
/** Extract can return large feed/HTML proxies as markdown. */
const MAX_EXTRACT_CHARS = 1_500_000;
const MAX_DISCOVERED = 8;

/** Directories / social pages that often look like feeds but aren't usable RSS. */
const BLOCKED_DISCOVERY_HOST_RE =
  /(^|\.)(linkedin\.com|facebook\.com|twitter\.com|x\.com|instagram\.com|feedspot\.com|alltop\.com|flipboard\.com)$/i;

const FEED_CONTENT_TYPE_RE =
  /(?:application|text)\/(?:rss|atom|rdf)\+xml|application\/xml|text\/xml/i;

const LINK_ALTERNATE_RE =
  /<link\b[^>]*\brel=["'][^"']*alternate[^"']*["'][^>]*>/gi;

export type FeedProbeResult =
  | { ok: true; mode: "feed"; feed: ThreatIntelRssFeed }
  | { ok: true; mode: "discovered"; candidates: ThreatIntelRssFeed[] }
  | { ok: false; message: string };

function normalizeHttpsUrl(raw: string): URL | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const url = new URL(withProtocol);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    url.hash = "";
    return url;
  } catch {
    return null;
  }
}

export function customFeedIdForUrl(url: string): string {
  const digest = createHash("sha256").update(url.trim().toLowerCase()).digest("hex").slice(0, 12);
  return `custom_${digest}`;
}

function decodeBasicEntities(value: string): string {
  return value
    .replace(/&raquo;/gi, "»")
    .replace(/&laquo;/gi, "«")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function labelFromHost(hostname: string): string {
  return hostname.replace(/^www\./i, "") || "Custom feed";
}

function extractChannelTitle(xml: string): string | null {
  const channel = xml.match(/<channel\b[^>]*>([\s\S]*?)<\/channel>/i)?.[1] ?? xml;
  const title =
    channel.match(/<title[^>]*>\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*<\/title>/i)?.[1] ??
    channel.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  if (!title) return null;
  const cleaned = decodeBasicEntities(title.replace(/<[^>]+>/g, " "));
  return cleaned.slice(0, 80) || null;
}

function isBlockedDiscoveryHost(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
    return BLOCKED_DISCOVERY_HOST_RE.test(host);
  } catch {
    return true;
  }
}

function looksLikeFeedXml(body: string, contentType: string | null): boolean {
  const head = body.slice(0, 800).toLowerCase();
  if (head.includes("<html") || head.includes("<!doctype html")) return false;
  if (FEED_CONTENT_TYPE_RE.test(contentType ?? "") && !head.includes("<html")) {
    // oEmbed / API XML without feed shape — reject.
    if (!head.includes("<rss") && !head.includes("<feed") && !head.includes("<rdf:rdf")) {
      return false;
    }
  }
  return (
    head.includes("<rss") ||
    head.includes("<feed") ||
    head.includes("<rdf:rdf") ||
    (head.includes("<?xml") && (head.includes("<channel") || head.includes("<entry")))
  );
}

/** Paths that almost always are the feed document itself, not an HTML discovery page. */
export function looksLikeDirectFeedUrl(url: string): boolean {
  try {
    const path = new URL(url).pathname.toLowerCase();
    return (
      /\/(?:feed|rss|atom)(?:\.xml)?\/?$/i.test(path) ||
      /\.(?:rss|atom|xml)$/i.test(path) ||
      /\/feeds?\//i.test(path)
    );
  } catch {
    return false;
  }
}

async function fetchUrlText(url: string): Promise<{
  finalUrl: string;
  contentType: string | null;
  body: string;
}> {
  if (looksLikeDirectFeedUrl(url)) {
    try {
      const fetched = await safePublicGet({
        url,
        timeoutMs: FETCH_TIMEOUT_MS,
        maxBytes: MAX_EXTRACT_CHARS,
        headers: { Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, */*" },
      });
      if (looksLikeFeedXml(fetched.body, fetched.contentType)) {
        return {
          finalUrl: fetched.finalUrl,
          contentType: fetched.contentType,
          body: fetched.body,
        };
      }
    } catch {
      // Fall through to Tavily for soft failures / non-XML surprise pages.
    }
  }

  const extracted = await extractViaTavily(url, {
    timeoutMs: FETCH_TIMEOUT_MS,
    maxChars: MAX_EXTRACT_CHARS,
    includeImages: false,
    // basic is enough to surface feed XML scrapes + page links for discovery.
    extractDepth: "basic",
  });
  if (!extracted.ok) {
    throw new Error(extracted.error);
  }
  if (isUnsafeArticleUrl(extracted.hit.url)) {
    throw new Error("That URL is not allowed.");
  }
  return {
    finalUrl: extracted.hit.url,
    // Tavily returns markdown/text — content-type is not authoritative here.
    contentType: null,
    body: extracted.hit.text,
  };
}

/** Markdown / prose often carries feed URLs when `<link rel=alternate>` is gone. */
const FEEDISH_URL_RE =
  /https?:\/\/[^\s"'<>)\]]+?(?:\/(?:feed|rss|atom)(?:\.xml)?(?:\/)?|\.(?:rss|atom|xml))(?:\?[^\s"'<>)\]]*)?/gi;

export function parseFeedUrlsFromText(text: string, baseUrl: string): ThreatIntelRssFeed[] {
  const out: ThreatIntelRssFeed[] = [];
  const seen = new Set<string>();

  for (const match of text.matchAll(FEEDISH_URL_RE)) {
    const raw = (match[0] ?? "").replace(/[.,;:!?)]+$/, "");
    let absolute: string;
    try {
      absolute = new URL(raw, baseUrl).toString();
    } catch {
      continue;
    }
    if (isUnsafeArticleUrl(absolute) || isBlockedDiscoveryHost(absolute)) continue;
    const key = absolute.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(buildFeedEntry(absolute, labelFromHost(new URL(absolute).hostname)));
    if (out.length >= MAX_DISCOVERED) break;
  }

  return out;
}

function buildFeedEntry(url: string, label: string): ThreatIntelRssFeed {
  return {
    id: customFeedIdForUrl(url),
    label: label.slice(0, 80),
    url,
    tags: ["custom"],
  };
}

export function parseFeedDiscoveryLinks(html: string, baseUrl: string): ThreatIntelRssFeed[] {
  const out: ThreatIntelRssFeed[] = [];
  const seen = new Set<string>();

  for (const match of html.matchAll(LINK_ALTERNATE_RE)) {
    const tag = match[0] ?? "";
    const type = tag.match(/\btype=["']([^"']+)["']/i)?.[1]?.toLowerCase() ?? "";
    if (type && !FEED_CONTENT_TYPE_RE.test(type) && !type.includes("xml")) continue;

    const href = tag.match(/\bhref=["']([^"']+)["']/i)?.[1]?.trim();
    if (!href) continue;

    let absolute: string;
    try {
      absolute = new URL(href, baseUrl).toString();
    } catch {
      continue;
    }
    if (isUnsafeArticleUrl(absolute) || isBlockedDiscoveryHost(absolute)) continue;

    const key = absolute.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const title = decodeBasicEntities(
      tag.match(/\btitle=["']([^"']+)["']/i)?.[1]?.trim() ||
        labelFromHost(new URL(absolute).hostname)
    );
    out.push(buildFeedEntry(absolute, title));
    if (out.length >= MAX_DISCOVERED) break;
  }

  return out;
}

export async function probeFeedOrDiscover(rawInput: string): Promise<FeedProbeResult> {
  const parsed = normalizeHttpsUrl(rawInput);
  if (!parsed) {
    return { ok: false, message: "Enter a valid http(s) URL." };
  }
  if (isUnsafeArticleUrl(parsed.toString()) || isBlockedDiscoveryHost(parsed.toString())) {
    return { ok: false, message: "That URL is not allowed." };
  }

  let fetched: { finalUrl: string; contentType: string | null; body: string };
  try {
    fetched = await fetchUrlText(parsed.toString());
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Could not reach that URL.",
    };
  }

  if (looksLikeFeedXml(fetched.body, fetched.contentType)) {
    const label =
      extractChannelTitle(fetched.body) ?? labelFromHost(new URL(fetched.finalUrl).hostname);
    const feed = buildFeedEntry(fetched.finalUrl, label);
    const items = parseThreatIntelRssXml(fetched.body, feed);
    if (items.length === 0) {
      return { ok: false, message: "That URL does not look like a usable RSS or Atom feed." };
    }
    return { ok: true, mode: "feed", feed };
  }

  const fromHtml = parseFeedDiscoveryLinks(fetched.body, fetched.finalUrl);
  const fromText = parseFeedUrlsFromText(fetched.body, fetched.finalUrl);
  const seen = new Set(fromHtml.map((feed) => feed.url.toLowerCase()));
  const candidates = [...fromHtml];
  for (const feed of fromText) {
    const key = feed.url.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    candidates.push(feed);
    if (candidates.length >= MAX_DISCOVERED) break;
  }
  if (candidates.length === 0) {
    return {
      ok: false,
      message:
        "No RSS/Atom feed found on that page. Paste a direct feed URL (…/rss.xml, …/feed, …/atom.xml).",
    };
  }

  return { ok: true, mode: "discovered", candidates };
}

export type PhraseDiscoverCandidate = ThreatIntelRssFeed & {
  source: "catalog" | "web";
};

export type PhraseDiscoverResult =
  | {
      ok: true;
      candidates: PhraseDiscoverCandidate[];
      liveSearchUsed: boolean;
      message: string;
    }
  | { ok: false; message: string };

const TAVILY_TIMEOUT_MS = 8_000;
const MAX_PHRASE_WEB_PAGES = 5;
const MAX_PHRASE_CANDIDATES = 10;

async function searchTavilyForFeedPages(phrase: string, apiKey: string): Promise<string[]> {
  const response = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: apiKey,
      query: `${phrase} RSS feed OR atom feed cybersecurity OR "threat intelligence" blog`,
      search_depth: "basic",
      max_results: MAX_PHRASE_WEB_PAGES,
      include_answer: false,
    }),
    signal: AbortSignal.timeout(TAVILY_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`Discovery search failed (${response.status})`);
  }
  const body = (await response.json()) as {
    results?: Array<{ url?: string }>;
  };
  return (body.results ?? [])
    .map((row) => row.url?.trim())
    .filter((url): url is string => typeof url === "string" && /^https?:\/\//i.test(url));
}

/**
 * Key-phrase discovery: rank catalog matches, then optionally probe the open web
 * for pages that advertise RSS/Atom feeds related to the phrase.
 */
export async function discoverFeedsByPhrase(
  phrase: string,
  options?: {
    catalogFeeds?: readonly ThreatIntelRssFeed[];
  }
): Promise<PhraseDiscoverResult> {
  const trimmed = phrase.trim();
  if (trimmed.length < 2) {
    return { ok: false, message: "Enter a short phrase to search (e.g. ransomware blogs)." };
  }

  // If they pasted a URL into the phrase box, reuse URL probe.
  if (/^https?:\/\//i.test(trimmed) || /\.[a-z]{2,}\//i.test(trimmed)) {
    const probed = await probeFeedOrDiscover(trimmed);
    if (!probed.ok) return { ok: false, message: probed.message };
    const candidates: PhraseDiscoverCandidate[] =
      probed.mode === "feed"
        ? [{ ...probed.feed, source: "web" }]
        : probed.candidates.map((feed) => ({ ...feed, source: "web" as const }));
    return {
      ok: true,
      candidates,
      liveSearchUsed: false,
      message:
        candidates.length === 1
          ? "Found a feed for that URL."
          : `Found ${candidates.length} feeds for that URL.`,
    };
  }

  const catalog = options?.catalogFeeds ?? FEED_LIBRARY_CATALOG;
  const catalogHits = catalog
    .map((feed) => ({
      feed,
      score: scoreFeedLibraryCatalogMatch(feed, trimmed),
    }))
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_PHRASE_CANDIDATES)
    .map(
      (row): PhraseDiscoverCandidate => ({
        ...row.feed,
        source: "catalog",
      })
    );

  const seenUrls = new Set(catalogHits.map((feed) => feed.url.toLowerCase()));
  const webHits: PhraseDiscoverCandidate[] = [];
  let liveSearchUsed = false;

  const apiKey = process.env.TAVILY_API_KEY?.trim();
  if (apiKey) {
    try {
      const pages = await searchTavilyForFeedPages(trimmed, apiKey);
      liveSearchUsed = pages.length > 0;
      const probes = await Promise.all(
        pages.slice(0, MAX_PHRASE_WEB_PAGES).map(async (url) => {
          if (isUnsafeArticleUrl(url) || isBlockedDiscoveryHost(url)) {
            return [] as ThreatIntelRssFeed[];
          }
          const result = await probeFeedOrDiscover(url);
          if (!result.ok) return [];
          // Prefer validated feed documents. For HTML pages, re-probe each
          // advertised feed URL so directory/list pages don't leak junk.
          if (result.mode === "feed") return [result.feed];
          const validated: ThreatIntelRssFeed[] = [];
          for (const candidate of result.candidates.slice(0, 3)) {
            if (isBlockedDiscoveryHost(candidate.url)) continue;
            const nested = await probeFeedOrDiscover(candidate.url);
            if (nested.ok && nested.mode === "feed") validated.push(nested.feed);
          }
          return validated;
        })
      );
      for (const batch of probes) {
        for (const feed of batch) {
          const key = feed.url.toLowerCase();
          if (seenUrls.has(key)) continue;
          seenUrls.add(key);
          webHits.push({ ...feed, source: "web" });
          if (catalogHits.length + webHits.length >= MAX_PHRASE_CANDIDATES) break;
        }
        if (catalogHits.length + webHits.length >= MAX_PHRASE_CANDIDATES) break;
      }
    } catch {
      // Soft-fail live discovery — catalog matches still useful.
    }
  }

  const candidates = [...catalogHits, ...webHits].slice(0, MAX_PHRASE_CANDIDATES);
  if (candidates.length === 0) {
    return {
      ok: false,
      message: liveSearchUsed
        ? "No feeds matched that phrase. Try different words, or paste a site/RSS URL."
        : apiKey
          ? "No feeds matched that phrase. Try different words, or paste a site/RSS URL."
          : "No catalog feeds matched. Paste a site/RSS URL, or configure TAVILY_API_KEY for open-web discovery.",
    };
  }

  const catalogCount = candidates.filter((row) => row.source === "catalog").length;
  const webCount = candidates.filter((row) => row.source === "web").length;
  const parts = [
    catalogCount > 0 ? `${catalogCount} from catalog` : null,
    webCount > 0 ? `${webCount} discovered` : null,
  ].filter(Boolean);

  return {
    ok: true,
    candidates,
    liveSearchUsed,
    message: `Found ${candidates.length} feed${candidates.length === 1 ? "" : "s"} (${parts.join(", ")}). Pick one to include.`,
  };
}
