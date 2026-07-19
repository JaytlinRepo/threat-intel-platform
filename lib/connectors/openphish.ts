// OpenPhish adapter — keyless phishing verdict. Unlike OTX pulses (associations),
// inclusion on the OpenPhish feed IS a determination: OpenPhish crawled and
// classified the URL as an active phishing site. Fills the dedicated-phishing gap
// (our other sources are malware/C2-focused). The community feed is a rolling
// window of currently-active phishing — sparse but high-precision when it hits.

import type { IndicatorType } from "../types";
import type { Adapter, AdapterContext, AdapterResult, NormalizedClaim } from "./types";
import { AdapterError } from "./types";

// OpenPhish publishes the free community feed here; openphish.com/feed.txt 302s to it.
const OPENPHISH_FEED = "https://raw.githubusercontent.com/openphish/public_feed/refs/heads/main/feed.txt";
const FEED_TTL_MS = 60 * 60 * 1000; // 1h — the community feed refreshes a few times/day

interface OpenPhishConfig {
  lookupValue?: string;
  lookupType?: IndicatorType;
}

interface FeedSnapshot {
  fetchedAt: number;
  urls: Set<string>;
  hosts: Set<string>;
}

// Module-level cache: the feed is identical for every indicator, so it's fetched
// once per TTL and reused across lookups (never per-indicator).
let feedCache: FeedSnapshot | null = null;
let inflight: Promise<FeedSnapshot> | null = null;

function hostOf(rawUrl: string): string | null {
  try {
    return new URL(rawUrl).hostname.toLowerCase();
  } catch {
    return null;
  }
}

function parseFeed(text: string): FeedSnapshot {
  const urls = new Set<string>();
  const hosts = new Set<string>();
  for (const line of text.split("\n")) {
    const url = line.trim();
    if (!url || url.startsWith("#")) continue;
    urls.add(url.toLowerCase());
    const host = hostOf(url);
    if (host) hosts.add(host);
  }
  return { fetchedAt: Date.now(), urls, hosts };
}

async function loadFeed(doFetch: typeof fetch, signal?: AbortSignal): Promise<FeedSnapshot> {
  if (feedCache && Date.now() - feedCache.fetchedAt < FEED_TTL_MS) return feedCache;
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const res = await doFetch(OPENPHISH_FEED, { signal });
      if (!res.ok) throw new AdapterError("transient", `OpenPhish feed returned ${res.status}`);
      const snapshot = parseFeed(await res.text());
      feedCache = snapshot;
      return snapshot;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

/** Exposed for tests — reset the module feed cache. */
export function __resetOpenPhishCache(): void {
  feedCache = null;
  inflight = null;
}

export const openphishAdapter: Adapter = {
  descriptor: {
    kind: "openphish",
    vendor: "OpenPhish",
    displayName: "OpenPhish (phishing feed)",
    pullOutput: "claims",
    authFields: [], // keyless — community feed needs no credentials
    defaultPollIntervalMinutes: 60,
  },

  async pull(ctx: AdapterContext): Promise<AdapterResult> {
    const config = ctx.config as OpenPhishConfig;
    const value = config.lookupValue?.trim().toLowerCase();
    if (!value || (config.lookupType !== "domain" && config.lookupType !== "url")) {
      return { claims: [] };
    }

    let feed: FeedSnapshot;
    try {
      feed = await loadFeed(ctx.fetch ?? fetch, ctx.signal);
    } catch (err) {
      throw err instanceof AdapterError
        ? err
        : new AdapterError("transient", "OpenPhish feed unavailable");
    }

    const listed =
      config.lookupType === "url"
        ? feed.urls.has(value) || (hostOf(value) ? feed.hosts.has(hostOf(value)!) : false)
        : feed.hosts.has(value);

    // Absence is NOT a benign verdict — the feed only covers currently-active
    // phishing — so emit a claim only on a hit.
    if (!listed) return { claims: [] };

    const now = new Date().toISOString();
    const claim: NormalizedClaim = {
      externalId: `openphish:${config.lookupType}:${value}`,
      indicatorType: config.lookupType,
      indicatorValue: value,
      claimType: "reputation_assertion",
      claimSummary: "Listed on OpenPhish as an active phishing site",
      sourceConfidence: 0.85,
      observedAt: now,
      assertedAt: now,
      signal: "supporting",
      hints: { tags: ["phishing"] },
    };
    return { claims: [claim], newestObservedAt: now };
  },
};
