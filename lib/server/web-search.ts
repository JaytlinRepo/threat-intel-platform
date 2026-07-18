/**
 * Scoped web search for the investigation agent — citations only, server-side.
 * Uses curated RSS for article intents, Tavily when TAVILY_API_KEY is set,
 * otherwise deterministic portal / search-hub links.
 */

import type { AgentCitationOrigin } from "@/lib/agent/types";
import {
  resolveThreatActorBrief,
  threatActorBriefSummarySnippet,
} from "@/lib/agent/threat-actor-briefs";
import { searchFreshRss } from "@/lib/server/freshrss";
import {
  isFeedBrowseIntent,
  parseRequestedArticleCount,
  searchThreatIntelRss,
} from "@/lib/server/threat-intel-rss";
import type { ThreatIntelRssFeed } from "@/lib/feeds/threat-intel-rss-feeds";

export type WebSearchHit = {
  title: string;
  url: string;
  snippet: string;
  origin?: AgentCitationOrigin;
};

export type WebSearchProvider = "tavily" | "rss" | "deterministic" | "hybrid";

export type WebSearchResponse = {
  query: string;
  provider: WebSearchProvider;
  results: WebSearchHit[];
};

/** Stamp origin on hits that lack one (merge preserves the first writer's stamp). */
export function withWebSearchOrigin(
  hits: ReadonlyArray<Omit<WebSearchHit, "origin"> & { origin?: AgentCitationOrigin }>,
  origin: AgentCitationOrigin
): WebSearchHit[] {
  return hits.map((hit) => ({
    ...hit,
    origin: hit.origin ?? origin,
  }));
}

const CVE_RE = /\bCVE-\d{4}-\d+\b/i;
const IP_RE = /\b(?:\d{1,3}\.){3}\d{1,3}\b/;
const DOMAIN_RE = /\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}\b/i;
const HASH_RE = /\b[a-fA-F0-9]{32,64}\b/;
const RELATED_INTENT_RE = /\brelated\b/i;
const ARTICLE_INTENT_RE =
  /\b(blog|forum|article|articles|document|documents|news|report|apt\d+|campaign|write[- ]?up|coverage|publication|press)\b/i;
/** Stricter gate for RSS pulls — avoid scanning feeds for every "report" / actor query. */
const RSS_ARTICLE_INTENT_RE =
  /\b(blog|forum|article|articles|document|documents|news|write[- ]?up|coverage|publication|press)\b/i;
const CVE_INTENT_RE = /\b(cve|vulnerability|exploit|kev)\b/i;
const INFRA_INTENT_RE = /\b(asn|whois|hosting|netblock|registrar)\b/i;
/** Prefer CISA.gov pages over DuckDuckGo/Google hubs for issuer / advisory asks. */
function isCisaAdvisoryWebSearchIntent(query: string): boolean {
  if (/\bcisa\b/i.test(query)) return true;
  // Don't steal CVE / actor research paths that merely mention "advisory".
  if (CVE_RE.test(query) || /\b(cve|nvd|vulnerability|exploit)\b/i.test(query)) return false;
  if (ACTOR_INTENT_RE.test(query) || /\bapt\d+\b/i.test(query)) return false;
  return /\b(advis\w*|known exploited|cybersecurity advisories?)\b/i.test(query);
}

const MAX_MERGED_RESULTS = 5;
const MAX_FEED_BROWSE_MERGED = 10;

function encodePathSegment(value: string): string {
  return encodeURIComponent(value);
}

const ACTOR_INTENT_RE = /\bthreat actor\b/i;

function extractThreatActorSearchTerm(query: string): string {
  const lead = query.match(/^(.+?)\s+threat actor\b/i)?.[1]?.trim();
  if (lead) return lead;
  return query.trim();
}

function deterministicThreatActorResults(query: string): WebSearchHit[] {
  const term = extractThreatActorSearchTerm(query);
  const encoded = encodePathSegment(term);
  const brief = resolveThreatActorBrief(term);
  const contextSnippet = brief ? threatActorBriefSummarySnippet(brief) : undefined;

  return [
    {
      title: "MITRE ATT&CK · group search",
      url: `https://attack.mitre.org/search/?query=${encoded}`,
      snippet:
        contextSnippet ??
        "Official ATT&CK group, technique, and campaign references when catalogued.",
    },
    {
      title: "AlienVault OTX · pulses",
      url: `https://otx.alienvault.com/browse/pulses/?q=${encoded}`,
      snippet: brief
        ? `Community pulses and IOCs tagged to ${brief.canonicalName} and related campaigns.`
        : "Community pulses and IOCs tagged to this actor or campaign name.",
    },
    {
      title: "Google · analyst reports",
      url: `https://www.google.com/search?q=${encodePathSegment(`${term} threat actor analysis`)}`,
      snippet: brief
        ? `Vendor write-ups on ${brief.canonicalName} (${brief.motivation}) — verify claims before acting.`
        : "Vendor and community write-ups — verify claims before acting.",
    },
  ];
}

function deterministicOpenWebSearchResults(query: string): WebSearchHit[] {
  const encoded = encodePathSegment(query);
  return [
    {
      title: "DuckDuckGo · open web",
      url: `https://duckduckgo.com/?q=${encoded}`,
      snippet: "Broad open-web search for blogs, news, and community reports on this topic.",
    },
    {
      title: "Google · threat reports",
      url: `https://www.google.com/search?q=${encoded}`,
      snippet: "Search public reporting — verify claims against vendor enrichment before acting.",
    },
  ];
}

function deterministicRelatedIocResults(query: string): WebSearchHit[] {
  const ip = query.match(IP_RE)?.[0];
  if (ip) {
    return [
      {
        title: `${ip} · VT relations graph`,
        url: `https://www.virustotal.com/gui/ip-address/${ip}/relations`,
        snippet: "Community relationship graph — co-resolved hosts, communicating files, and passive pivots.",
      },
      {
        title: `${ip} · AlienVault OTX`,
        url: `https://otx.alienvault.com/indicator/ip/${ip}`,
        snippet: "Community pulses and passive-DNS style pivots when published on OTX.",
      },
      {
        title: `Threat reports · ${ip}`,
        url: `https://www.google.com/search?q=${encodePathSegment(query)}`,
        snippet: "Open-web reports that co-mention this address with other infrastructure.",
      },
    ];
  }

  const domain = query.match(DOMAIN_RE)?.[0];
  if (domain) {
    return [
      {
        title: `${domain} · VT relations`,
        url: `https://www.virustotal.com/gui/domain/${domain}/relations`,
        snippet: "Related domains, URLs, and passive-DNS style community pivots.",
      },
      {
        title: `${domain} · AlienVault OTX`,
        url: `https://otx.alienvault.com/indicator/domain/${domain}`,
        snippet: "Community pulses and related indicators on OTX.",
      },
      {
        title: `Threat reports · ${domain}`,
        url: `https://www.google.com/search?q=${encodePathSegment(query)}`,
        snippet: "Open-web reports tying this domain to campaigns or other IOCs.",
      },
    ];
  }

  const hash = query.match(HASH_RE)?.[0];
  if (hash) {
    return [
      {
        title: `${hash.slice(0, 12)}… · VT relations`,
        url: `https://www.virustotal.com/gui/file/${hash}/relations`,
        snippet: "Files, URLs, and hosts seen together with this sample in community data.",
      },
      {
        title: `${hash.slice(0, 12)}… · MalwareBazaar`,
        url: `https://bazaar.abuse.ch/browse.php?search=sha256:${hash}`,
        snippet: "Related malware sample metadata when listed in abuse.ch collections.",
      },
    ];
  }

  return [];
}

function deterministicCveDiscoveryResults(query: string): WebSearchHit[] {
  const ip = query.match(IP_RE)?.[0];
  const hits: WebSearchHit[] = [
    {
      title: "CISA KEV catalog",
      url: "https://www.cisa.gov/known-exploited-vulnerabilities-catalog",
      snippet: "Check whether related CVEs appear on the Known Exploited Vulnerabilities catalog.",
    },
    ...deterministicOpenWebSearchResults(query),
  ];

  if (ip) {
    hits.unshift({
      title: `NVD search · ${ip}`,
      url: `https://nvd.nist.gov/vuln/search/results?form_type=Basic&results_type=overview&query=${encodePathSegment(ip)}`,
      snippet: "Search NVD references that mention this host or service context.",
    });
  }

  return hits;
}

function deterministicInfrastructureResults(query: string): WebSearchHit[] {
  const ip = query.match(IP_RE)?.[0];
  if (ip) {
    return [
      {
        title: `${ip} · BGPView`,
        url: `https://bgpview.io/ip/${ip}`,
        snippet: "ASN, prefix, and routing context from public BGP data.",
      },
      {
        title: `${ip} · VirusTotal`,
        url: `https://www.virustotal.com/gui/ip-address/${ip}`,
        snippet: "WHOIS and network owner fields from community submissions.",
      },
      ...deterministicOpenWebSearchResults(`${ip} ASN whois hosting provider`),
    ];
  }

  const domain = query.match(DOMAIN_RE)?.[0];
  if (domain) {
    return [
      {
        title: `${domain} · VirusTotal WHOIS`,
        url: `https://www.virustotal.com/gui/domain/${domain}`,
        snippet: "Registrar, creation date, and hosting context from public submissions.",
      },
      ...deterministicOpenWebSearchResults(`${domain} whois registrar hosting`),
    ];
  }

  return deterministicOpenWebSearchResults(query);
}

function deterministicIocWebResults(query: string): WebSearchHit[] {
  const ip = query.match(IP_RE)?.[0];
  if (ip) {
    return [
      {
        title: `${ip} · VirusTotal (community verdicts)`,
        url: `https://www.virustotal.com/gui/ip-address/${ip}`,
        snippet: "Public community and vendor detections — compare with your lookup enrichment.",
      },
      {
        title: `${ip} · AbuseIPDB (user reports)`,
        url: `https://www.abuseipdb.com/check/${ip}`,
        snippet: "Crowdsourced abuse reports and confidence score from the open web.",
      },
      {
        title: `${ip} · AlienVault OTX`,
        url: `https://otx.alienvault.com/indicator/ip/${ip}`,
        snippet: "Community pulses, tags, and passive-DNS style context from OTX.",
      },
      {
        title: `${ip} · GreyNoise visualizer`,
        url: `https://viz.greynoise.io/ip/${ip}`,
        snippet: "Internet noise vs targeted scanning classification from GreyNoise.",
      },
    ];
  }

  const domain = query.match(DOMAIN_RE)?.[0];
  if (domain) {
    return [
      {
        title: `${domain} · VirusTotal`,
        url: `https://www.virustotal.com/gui/domain/${domain}`,
        snippet: "Public domain reputation and community comments.",
      },
      {
        title: `${domain} · URLhaus (abuse.ch)`,
        url: `https://urlhaus.abuse.ch/browse.php?search=${encodePathSegment(domain)}`,
        snippet: "Malware distribution and phishing host reports when listed.",
      },
      {
        title: `${domain} · AlienVault OTX`,
        url: `https://otx.alienvault.com/indicator/domain/${domain}`,
        snippet: "Community pulses and related indicators on OTX.",
      },
    ];
  }

  const hash = query.match(HASH_RE)?.[0];
  if (hash) {
    return [
      {
        title: `${hash.slice(0, 12)}… · VirusTotal`,
        url: `https://www.virustotal.com/gui/file/${hash}`,
        snippet: "Sandbox and AV vendor detections from the open web.",
      },
      {
        title: `${hash.slice(0, 12)}… · MalwareBazaar`,
        url: `https://bazaar.abuse.ch/browse.php?search=sha256:${hash}`,
        snippet: "Malware sample metadata when this hash is in abuse.ch collections.",
      },
    ];
  }

  return [];
}

function deterministicCisaAdvisoryResults(): WebSearchHit[] {
  return [
    {
      title: "CISA · Cybersecurity Advisories",
      url: "https://www.cisa.gov/news-events/cybersecurity-advisories",
      snippet:
        "Official CISA cybersecurity advisories (AA / alert series) — current and archived publications for defenders.",
    },
    {
      title: "CISA · Alerts",
      url: "https://www.cisa.gov/news-events/alerts",
      snippet: "Time-sensitive CISA alerts and operational guidance.",
    },
    {
      title: "CISA · Known Exploited Vulnerabilities (KEV)",
      url: "https://www.cisa.gov/known-exploited-vulnerabilities-catalog",
      snippet: "Catalog of vulnerabilities CISA reports as exploited in the wild — review before prioritizing patches.",
    },
  ];
}

function deterministicWebSearchResults(query: string): WebSearchHit[] {
  const cve = query.match(CVE_RE)?.[0]?.toUpperCase();
  if (cve) {
    return [
      {
        title: `${cve} · NVD`,
        url: `https://nvd.nist.gov/vuln/detail/${cve}`,
        snippet: `Official NVD record for ${cve}. Review CVSS, CWE, and references before acting.`,
      },
      {
        title: `${cve} · CISA KEV catalog`,
        url: "https://www.cisa.gov/known-exploited-vulnerabilities-catalog",
        snippet: "Check whether this CVE appears on the Known Exploited Vulnerabilities catalog.",
      },
    ];
  }

  // CISA / advisories before generic "report|news" article hubs (DuckDuckGo/Google).
  if (isCisaAdvisoryWebSearchIntent(query)) {
    return deterministicCisaAdvisoryResults();
  }

  // Article/document asks must not fall into related-IOC portals (VT/OTX) just because
  // the user said "related to this indicator". Keep this gate narrow (RSS intent) so
  // "report" alone on actor queries still reaches MITRE/OTX portals.
  if (isRssArticleWebSearchIntent(query)) {
    return deterministicOpenWebSearchResults(query);
  }

  if (RELATED_INTENT_RE.test(query)) {
    const related = deterministicRelatedIocResults(query);
    if (related.length > 0) return related;
  }

  if (ACTOR_INTENT_RE.test(query)) {
    return deterministicThreatActorResults(query);
  }

  if (ARTICLE_INTENT_RE.test(query)) {
    return deterministicOpenWebSearchResults(query);
  }

  if (CVE_INTENT_RE.test(query)) {
    return deterministicCveDiscoveryResults(query);
  }

  if (INFRA_INTENT_RE.test(query)) {
    const infra = deterministicInfrastructureResults(query);
    if (infra.length > 0) return infra;
  }

  const iocHits = deterministicIocWebResults(query);
  if (iocHits.length > 0) {
    return iocHits;
  }

  return [
    {
      title: "DuckDuckGo · open web",
      url: `https://duckduckgo.com/?q=${encodePathSegment(query)}`,
      snippet:
        "Search blogs, forums, and news. Configure TAVILY_API_KEY for richer in-chat article citations.",
    },
  ];
}

export function isArticleWebSearchIntent(query: string): boolean {
  return ARTICLE_INTENT_RE.test(query);
}

export function isRssArticleWebSearchIntent(query: string): boolean {
  if (RSS_ARTICLE_INTENT_RE.test(query)) return true;
  // "what does Recorded Future feed have on this" — Feed library / RSS browse
  if (/\bfeeds?\b/i.test(query)) return true;
  return false;
}

function mergeWebSearchHits(
  batches: WebSearchHit[][],
  maxResults = MAX_MERGED_RESULTS
): WebSearchHit[] {
  const seen = new Set<string>();
  const merged: WebSearchHit[] = [];
  for (const batch of batches) {
    for (const hit of batch) {
      const key = hit.url.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      merged.push(hit);
      if (merged.length >= maxResults) return merged;
    }
  }
  return merged;
}

function resolveProvider(input: {
  rssCount: number;
  tavilyUsed: boolean;
  deterministicUsed: boolean;
}): WebSearchProvider {
  const sources = [
    input.rssCount > 0 ? "rss" : null,
    input.tavilyUsed ? "tavily" : null,
    input.deterministicUsed ? "deterministic" : null,
  ].filter(Boolean);
  if (sources.length > 1) return "hybrid";
  if (sources[0] === "rss") return "rss";
  if (sources[0] === "tavily") return "tavily";
  return "deterministic";
}

const TAVILY_TIMEOUT_MS = 8_000;

async function runTavilySearch(query: string, apiKey: string): Promise<WebSearchHit[]> {
  const response = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: apiKey,
      query,
      search_depth: "basic",
      max_results: 5,
      include_answer: false,
    }),
    signal: AbortSignal.timeout(TAVILY_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Web search failed (${response.status})`);
  }

  const body = (await response.json()) as {
    results?: Array<{ title?: string; url?: string; content?: string }>;
  };

  return (body.results ?? [])
    .filter((row) => row.url && row.title && /^https?:\/\//i.test(row.url))
    .map((row) => ({
      title: row.title!,
      url: row.url!,
      snippet: (row.content ?? "").slice(0, 280),
    }));
}

interface RunWebSearchOptions {
  /**
   * User's green-checked Feed library feeds.
   * When `rssSource` is `user_library`, only these are searched (not built-ins).
   */
  extraRssFeeds?: readonly ThreatIntelRssFeed[];
  /**
   * `user_library` — Lookup with Feed library connected: search only the
   * analyst's included feeds (never the platform built-in catalog / FreshRSS).
   * `platform` (default) — built-in threat-intel RSS + optional extras.
   */
  rssSource?: "platform" | "user_library";
}

// Short-TTL result cache. The same query recurs constantly — re-asking about an
// indicator builds the same auto-search query, and the deterministic waterfall
// re-runs it. RSS feeds are already cached (20 min); this dedupes the provider
// call + merge for identical queries. Capped so unbounded queries can't leak.
const WEB_SEARCH_CACHE_TTL_MS = 5 * 60 * 1000;
const WEB_SEARCH_CACHE_MAX = 200;
type WebSearchCacheEntry = { at: number; response: WebSearchResponse };
const webSearchCache = new Map<string, WebSearchCacheEntry>();

/** Test / ops — clear the in-memory web-search result cache. */
export function clearWebSearchCache(): void {
  webSearchCache.clear();
}

function webSearchCacheKey(query: string, options?: RunWebSearchOptions): string {
  const feeds = (options?.extraRssFeeds ?? [])
    .map((feed) => feed.id)
    .sort()
    .join(",");
  return `${options?.rssSource ?? "platform"}|${feeds}|${query.trim().toLowerCase()}`;
}

export async function runWebSearch(
  query: string,
  options?: RunWebSearchOptions
): Promise<WebSearchResponse> {
  const trimmed = query.trim();
  if (!trimmed) return runWebSearchUncached(query, options);

  const key = webSearchCacheKey(trimmed, options);
  const cached = webSearchCache.get(key);
  if (cached && Date.now() - cached.at < WEB_SEARCH_CACHE_TTL_MS) {
    return cached.response;
  }

  const response = await runWebSearchUncached(query, options);
  webSearchCache.set(key, { at: Date.now(), response });
  if (webSearchCache.size > WEB_SEARCH_CACHE_MAX) {
    const oldest = webSearchCache.keys().next().value;
    if (oldest !== undefined) webSearchCache.delete(oldest);
  }
  return response;
}

async function runWebSearchUncached(
  query: string,
  options?: RunWebSearchOptions
): Promise<WebSearchResponse> {
  const trimmed = query.trim();
  if (!trimmed) {
    return { query: trimmed, provider: "deterministic", results: [] };
  }

  const wantsRssArticles = isRssArticleWebSearchIntent(trimmed);
  const extraRssFeeds = options?.extraRssFeeds ?? [];
  const userLibraryOnly = options?.rssSource === "user_library";
  const articleLimit =
    parseRequestedArticleCount(trimmed) ??
    (isFeedBrowseIntent(trimmed) ? MAX_FEED_BROWSE_MERGED : MAX_MERGED_RESULTS);
  const mergeLimit = Math.min(
    Math.max(articleLimit, MAX_MERGED_RESULTS),
    MAX_FEED_BROWSE_MERGED
  );
  // Owner FreshRSS is opt-in (FRESHRSS_SHARE_WITH_LOOKUP=1) and only consulted
  // for article/RSS intents on the platform path — Lookup users with Feed
  // library connected stay scoped to their own included feeds.
  const [rssHits, libraryRssHits, freshRssHits] = await Promise.all([
    wantsRssArticles && !userLibraryOnly
      ? searchThreatIntelRss(trimmed, { limit: mergeLimit })
      : Promise.resolve([]),
    wantsRssArticles && extraRssFeeds.length > 0
      ? searchThreatIntelRss(trimmed, { feeds: extraRssFeeds, limit: mergeLimit })
      : Promise.resolve([]),
    wantsRssArticles && !userLibraryOnly ? searchFreshRss(trimmed) : Promise.resolve([]),
  ]);

  const feedBrowseHits = [...freshRssHits, ...libraryRssHits, ...rssHits];
  const preferFeedCitations =
    wantsRssArticles && isFeedBrowseIntent(trimmed) && feedBrowseHits.length > 0;

  const apiKey = process.env.TAVILY_API_KEY?.trim();
  let tavilyHits: WebSearchHit[] = [];
  let tavilyUsed = false;
  let deterministicHits: WebSearchHit[] = [];
  let deterministicUsed = false;

  // Named-feed browse ("pull articles from Mandiant") — don't dilute RSS with
  // Tavily homepage noise when the feed already returned citations.
  if (!preferFeedCitations && apiKey) {
    try {
      tavilyHits = await runTavilySearch(trimmed, apiKey);
      tavilyUsed = tavilyHits.length > 0;
    } catch {
      deterministicHits = deterministicWebSearchResults(trimmed);
      deterministicUsed = true;
    }
  }

  if (!preferFeedCitations && !tavilyUsed) {
    // When pulling articles, never use related-IOC portal packs as the filler.
    deterministicHits = wantsRssArticles
      ? deterministicOpenWebSearchResults(trimmed)
      : deterministicWebSearchResults(trimmed);
    deterministicUsed = true;
  }

  // Articles: when rssSource=user_library, only included Feed library feeds;
  // otherwise FreshRSS → library extras → built-ins → live search.
  const results = wantsRssArticles
    ? mergeWebSearchHits(
        preferFeedCitations
          ? [
              withWebSearchOrigin(freshRssHits, "freshrss"),
              withWebSearchOrigin(libraryRssHits, "feed_library"),
              withWebSearchOrigin(rssHits, "rss"),
            ]
          : [
              withWebSearchOrigin(freshRssHits, "freshrss"),
              withWebSearchOrigin(libraryRssHits, "feed_library"),
              withWebSearchOrigin(rssHits, "rss"),
              withWebSearchOrigin(tavilyHits, "tavily"),
              withWebSearchOrigin(deterministicHits, "deterministic"),
            ],
        mergeLimit
      )
    : mergeWebSearchHits(
        [
          withWebSearchOrigin(tavilyHits, "tavily"),
          withWebSearchOrigin(deterministicHits, "deterministic"),
        ],
        mergeLimit
      );

  return {
    query: trimmed,
    provider: resolveProvider({
      rssCount:
        (wantsRssArticles ? rssHits.length + libraryRssHits.length : 0) + freshRssHits.length,
      tavilyUsed,
      deterministicUsed:
        deterministicUsed &&
        results.some((hit) => deterministicHits.some((det) => det.url === hit.url)),
    }),
    results,
  };
}

export function formatWebSearchNarrative(response: WebSearchResponse): string {
  if (response.results.length === 0) {
    return `No web results for **${response.query}**.`;
  }

  return [
    `Found **${response.results.length}** public reference${response.results.length === 1 ? "" : "s"} for **${response.query}**.`,
    "These are external citations — verify against your tenant evidence before action.",
  ].join("\n\n");
}

/** @deprecated Prefer structured hits + `formatWebSearchNarrative` for chat rendering. */
export function formatWebSearchCitations(response: WebSearchResponse): string {
  return formatWebSearchNarrative(response);
}
