/**
 * Shared RSS feed catalog + types — safe for client imports.
 * Fetch/SSRF logic lives in lib/server/threat-intel-rss.ts (server-only).
 */

export type ThreatIntelRssFeed = {
  id: string;
  label: string;
  url: string;
  tags?: string[];
};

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
