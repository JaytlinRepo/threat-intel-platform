// FreshRSS (https://freshrss.org) — owner-curated RSS via Google Reader API.
// Additional article source alongside built-in threat-intel feeds; never replaces
// open web search. Soft-fails to [] so it cannot break the search path.
//
// MULTI-TENANT WARNING: when shared, every Lookup tenant's agent can receive
// citations from THIS instance's feeds. Leave FRESHRSS_SHARE_WITH_LOOKUP unset
// (or 0) unless that is intentional.
//
// Config (server-side only):
//   FRESHRSS_BASE_URL           e.g. https://rss.example.com  (no trailing /api)
//   FRESHRSS_USER               FreshRSS username
//   FRESHRSS_API_PASSWORD       Profile → API password
//   FRESHRSS_STREAM             optional GReader stream id (label/category)
//   FRESHRSS_SHARE_WITH_LOOKUP  set to 1 to expose matches in Lookup web search

import {
  matchThreatIntelRssItems,
  type ThreatIntelRssCitation,
  type ThreatIntelRssItem,
} from "./threat-intel-rss";

interface FreshRssConfig {
  baseUrl: string;
  user: string;
  apiPassword: string;
  stream: string;
}

const DEFAULT_STREAM = "user/-/state/com.google/reading-list";
const FETCH_TIMEOUT_MS = 4_000;
/** How many recent items to pull and filter locally (GReader has no keyword search). */
const FETCH_COUNT = 100;
const MAX_RESULTS = 5;
const AUTH_TTL_MS = 30 * 60_000;
const ITEMS_CACHE_TTL_MS = 5 * 60_000;

/**
 * Encode a GReader stream id for the path WITHOUT turning `/` into `%2F`.
 * Apache often 404s `%2F` unless `AllowEncodedSlashes On` — EasyRSS and other
 * clients leave path separators literal and only encode per-segment chars.
 */
export function encodeGReaderStreamPath(stream: string): string {
  return stream
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

function readConfig(): FreshRssConfig | null {
  const baseUrl = process.env.FRESHRSS_BASE_URL?.trim();
  const user = process.env.FRESHRSS_USER?.trim();
  const apiPassword = process.env.FRESHRSS_API_PASSWORD?.trim();
  if (!baseUrl || !user || !apiPassword) return null;
  return {
    baseUrl: baseUrl.replace(/\/+$/, ""),
    user,
    apiPassword,
    stream: process.env.FRESHRSS_STREAM?.trim() || DEFAULT_STREAM,
  };
}

export function isFreshRssConfigured(): boolean {
  return readConfig() !== null;
}

/** Credentials present AND explicitly shared into Lookup agent web search. */
export function isFreshRssSharedWithLookup(): boolean {
  return isFreshRssConfigured() && process.env.FRESHRSS_SHARE_WITH_LOOKUP?.trim() === "1";
}

let cachedAuth: { token: string; at: number } | null = null;
let cachedItems: { items: ThreatIntelRssItem[]; at: number; streamKey: string } | null = null;

/** Reset caches — exported for tests. */
export function clearFreshRssAuthCache(): void {
  cachedAuth = null;
  cachedItems = null;
}

async function clientLogin(cfg: FreshRssConfig, force = false): Promise<string | null> {
  if (!force && cachedAuth && Date.now() - cachedAuth.at < AUTH_TTL_MS) {
    return cachedAuth.token;
  }
  const res = await fetch(`${cfg.baseUrl}/api/greader.php/accounts/ClientLogin`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ Email: cfg.user, Passwd: cfg.apiPassword }).toString(),
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) {
    cachedAuth = null;
    return null;
  }
  const text = await res.text();
  const token = text
    .split(/\r?\n/)
    .find((line) => line.startsWith("Auth="))
    ?.slice("Auth=".length)
    .trim();
  if (!token) {
    cachedAuth = null;
    return null;
  }
  cachedAuth = { token, at: Date.now() };
  return token;
}

interface GReaderItem {
  title?: string;
  published?: number;
  canonical?: Array<{ href?: string }>;
  alternate?: Array<{ href?: string }>;
  summary?: { content?: string };
  content?: { content?: string };
  origin?: { title?: string };
}

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function mapItem(item: GReaderItem): ThreatIntelRssItem | null {
  const url = item.canonical?.[0]?.href || item.alternate?.[0]?.href;
  const title = (item.title || "").trim();
  if (!url || !/^https?:\/\//i.test(url) || !title) return null;
  return {
    feedId: "freshrss",
    feedLabel: item.origin?.title?.trim() || "Your feeds",
    title,
    url,
    summary: stripHtml(item.summary?.content || item.content?.content || "").slice(0, 400),
    publishedAt: item.published ? new Date(item.published * 1000).toISOString() : undefined,
  };
}

async function fetchRecentItems(
  cfg: FreshRssConfig,
  token: string
): Promise<{ items: ThreatIntelRssItem[]; unauthorized: boolean }> {
  const streamKey = `${cfg.baseUrl}|${cfg.stream}`;
  if (
    cachedItems &&
    cachedItems.streamKey === streamKey &&
    Date.now() - cachedItems.at < ITEMS_CACHE_TTL_MS
  ) {
    return { items: cachedItems.items, unauthorized: false };
  }

  const url =
    `${cfg.baseUrl}/api/greader.php/reader/api/0/stream/contents/` +
    `${encodeGReaderStreamPath(cfg.stream)}?output=json&n=${FETCH_COUNT}`;
  const res = await fetch(url, {
    headers: { Authorization: `GoogleLogin auth=${token}` },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (res.status === 401 || res.status === 403) {
    return { items: [], unauthorized: true };
  }
  if (!res.ok) return { items: [], unauthorized: false };
  const body = (await res.json()) as { items?: GReaderItem[] };
  const items = (body.items ?? [])
    .map(mapItem)
    .filter((item): item is ThreatIntelRssItem => item !== null);
  cachedItems = { items, at: Date.now(), streamKey };
  return { items, unauthorized: false };
}

async function loadItems(cfg: FreshRssConfig): Promise<ThreatIntelRssItem[]> {
  const token = await clientLogin(cfg);
  if (!token) return [];
  const first = await fetchRecentItems(cfg, token);
  if (!first.unauthorized) return first.items;

  // Auth expired / rotated — refresh token once and retry.
  cachedAuth = null;
  cachedItems = null;
  const refreshed = await clientLogin(cfg, true);
  if (!refreshed) return [];
  const second = await fetchRecentItems(cfg, refreshed);
  return second.items;
}

/**
 * Articles from the owner's FreshRSS aggregator matching the query.
 * Returns [] when unconfigured, not shared, or on any error — never throws.
 */
export async function searchFreshRss(query: string): Promise<ThreatIntelRssCitation[]> {
  if (!isFreshRssSharedWithLookup()) return [];
  const cfg = readConfig();
  if (!cfg || !query.trim()) return [];
  try {
    const items = await loadItems(cfg);
    return matchThreatIntelRssItems(items, query, MAX_RESULTS);
  } catch {
    return [];
  }
}
