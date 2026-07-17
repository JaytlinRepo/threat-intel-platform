/**
 * Real held-out authority feeds for the outcome oracle. These GRADE verdicts;
 * they are never used in scoring (abuse.ch / src_abuse_ch is in ORACLE_SOURCE_IDS
 * and stripped from scoring, so no leakage).
 *
 *  - MALICIOUS: abuse.ch Feodo Tracker botnet-C2 IP blocklist (public JSON, no
 *    key). Extensible to URLhaus (URLs), MalwareBazaar (hashes) behind the same
 *    interface.
 *  - BENIGN: a top-domain anchor set (well-known good). Extensible to a live
 *    top-list feed (Tranco / Umbrella / Cloudflare Radar).
 *
 * Feeds are cached with a TTL; on any fetch failure the set is empty, so the
 * oracle simply confirms nothing (verdict stays unrevealed/censored — safe).
 */

import type { LedgeredVerdict } from "./ledger";
import { AuthorityConfirmation, LiveOracleFeedDeps } from "./oracle-feed-live";

const FEODO_URL = "https://feodotracker.abuse.ch/downloads/ipblocklist.json";
const MALWAREBAZAAR_URL = "https://bazaar.abuse.ch/export/txt/sha256/recent/";
const URLHAUS_URL = "https://urlhaus.abuse.ch/downloads/text_online/";
const FEED_TTL_MS = 6 * 60 * 60 * 1000; // 6h

/** Parse an abuse.ch plain-text bulk feed (# comments, one value per line). */
async function loadTextSet(
  url: string,
  transform: (line: string) => string | null,
  fetchImpl: typeof fetch,
  cache: { set: Set<string>; at: number } | null
): Promise<{ set: Set<string>; cache: { set: Set<string>; at: number } }> {
  if (cache && Date.now() - cache.at < FEED_TTL_MS) return { set: cache.set, cache };
  try {
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`${url} ${res.status}`);
    const text = await res.text();
    const set = new Set<string>();
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith("#")) continue;
      const v = transform(line);
      if (v) set.add(v);
    }
    const next = { set, at: Date.now() };
    return { set, cache: next };
  } catch {
    return { set: cache?.set ?? new Set(), cache: cache ?? { set: new Set(), at: 0 } };
  }
}

function hostFromUrl(value: string): string {
  return value.replace(/^[a-z]+:\/\//i, "").split("/")[0].split(":")[0].toLowerCase();
}

let mbCache: { set: Set<string>; at: number } | null = null;
/** MalwareBazaar recent SHA256 hashes (public, no key). */
export async function loadMalwareBazaarRecent(fetchImpl: typeof fetch = fetch): Promise<Set<string>> {
  const r = await loadTextSet(MALWAREBAZAAR_URL, (l) => l.split(",")[0].replace(/"/g, "").toLowerCase(), fetchImpl, mbCache);
  mbCache = r.cache;
  return r.set;
}

let urlhausUrlCache: { set: Set<string>; at: number } | null = null;
let urlhausHostCache: { set: Set<string>; at: number } | null = null;
/** URLhaus online malicious URLs + their hosts (public, no key). */
export async function loadUrlhausOnline(
  fetchImpl: typeof fetch = fetch
): Promise<{ urls: Set<string>; hosts: Set<string> }> {
  const u = await loadTextSet(URLHAUS_URL, (l) => l, fetchImpl, urlhausUrlCache);
  urlhausUrlCache = u.cache;
  const hosts = new Set<string>();
  for (const url of u.set) hosts.add(hostFromUrl(url));
  urlhausHostCache = { set: hosts, at: Date.now() };
  return { urls: u.set, hosts };
}

interface FeodoEntry {
  ip_address: string;
  first_seen?: string;
  last_online?: string;
}

let feodoCache: { map: Map<string, Date>; at: number } | null = null;

/** abuse.ch Feodo Tracker C2 IPs → { ip: firstSeen }. Cached, fail-open-empty. */
export async function loadFeodoBlocklist(
  fetchImpl: typeof fetch = fetch
): Promise<Map<string, Date>> {
  if (feodoCache && Date.now() - feodoCache.at < FEED_TTL_MS) return feodoCache.map;
  try {
    const res = await fetchImpl(FEODO_URL, { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(`feodo ${res.status}`);
    const rows = (await res.json()) as FeodoEntry[];
    const map = new Map<string, Date>();
    for (const r of rows) {
      if (!r.ip_address) continue;
      map.set(r.ip_address, r.first_seen ? new Date(r.first_seen) : new Date());
    }
    feodoCache = { map, at: Date.now() };
    return map;
  } catch {
    return feodoCache?.map ?? new Map(); // fail-open: confirm nothing
  }
}

/** Benign top-domain anchor. Well-known good; extend with a live top-list feed. */
const TOP_DOMAINS = new Set<string>([
  "google.com", "youtube.com", "facebook.com", "microsoft.com", "apple.com",
  "amazon.com", "wikipedia.org", "cloudflare.com", "github.com", "linkedin.com",
  "instagram.com", "x.com", "twitter.com", "netflix.com", "office.com",
  "live.com", "microsoftonline.com", "windows.com", "bing.com", "yahoo.com",
  "reddit.com", "wordpress.org", "mozilla.org", "adobe.com", "zoom.us",
  "dropbox.com", "salesforce.com", "oracle.com", "ibm.com", "cisco.com",
  "akamai.com", "fastly.com", "gstatic.com", "googleapis.com", "cloudfront.net",
]);

function rootDomain(value: string): string {
  const host = value.replace(/^[a-z]+:\/\//i, "").split("/")[0].split(":")[0].toLowerCase();
  const parts = host.split(".");
  return parts.length >= 2 ? parts.slice(-2).join(".") : host;
}

type Ref = Pick<LedgeredVerdict, "indicatorId" | "value" | "type">;

/** Build the production LiveOracleFeed deps over the real held-out feeds. */
export function buildLiveOracleDeps(fetchImpl: typeof fetch = fetch): LiveOracleFeedDeps {
  return {
    async confirmMalicious(entry: Ref): Promise<AuthorityConfirmation | null> {
      if (entry.type === "ip") {
        const at = (await loadFeodoBlocklist(fetchImpl)).get(entry.value);
        if (at) return { source: "src_abuse_ch", at }; // Feodo Tracker C2
      }
      if (entry.type === "hash_sha256") {
        const mb = await loadMalwareBazaarRecent(fetchImpl);
        if (mb.has(entry.value.toLowerCase())) return { source: "src_abuse_ch", at: new Date() }; // MalwareBazaar
      }
      if (entry.type === "url" || entry.type === "domain") {
        const { urls, hosts } = await loadUrlhausOnline(fetchImpl);
        const host = hostFromUrl(entry.value);
        // Exact URL match always counts. Host-match only when the host isn't a
        // known-benign shared-hosting domain — a top-list domain appearing in
        // URLhaus means a specific malicious URL is hosted there, not that the
        // domain itself is bad (avoids flagging github.com / a raw.githubusercontent host).
        if (urls.has(entry.value)) return { source: "src_abuse_ch", at: new Date() };
        if (hosts.has(host) && !TOP_DOMAINS.has(rootDomain(host))) {
          return { source: "src_abuse_ch", at: new Date() };
        }
      }
      return null;
    },
    async confirmBenign(entry: Ref): Promise<AuthorityConfirmation | null> {
      if (entry.type === "domain" || entry.type === "url") {
        if (TOP_DOMAINS.has(rootDomain(entry.value))) {
          return { source: "src_toplist", at: new Date() };
        }
      }
      // GreyNoise RIOT (benign IP infra) plugs in here.
      return null;
    },
  };
}
