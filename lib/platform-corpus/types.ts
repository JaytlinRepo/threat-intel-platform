/**
 * Class A public IOC corpora — bulk-downloadable, tenant-agnostic feeds
 * indexed in Postgres for corpus-first enrichment (decisions.md §37).
 */

import type { IndicatorType, IntegrationKind } from "@/lib/types";

export type PlatformCorpusId =
  | "feodo"
  | "urlhaus"
  | "malwarebazaar"
  | "threatfox"
  | "openphish"
  | "tor_exit";

export const PLATFORM_CORPUS_IDS: readonly PlatformCorpusId[] = [
  "feodo",
  "urlhaus",
  "malwarebazaar",
  "threatfox",
  "openphish",
  "tor_exit",
] as const;

/** Freshness TTL before enrichFromSource falls back to the live adapter. */
export const CORPUS_FRESHNESS_TTL_MS: Record<PlatformCorpusId, number> = {
  feodo: 12 * 60 * 60 * 1000,
  urlhaus: 6 * 60 * 60 * 1000,
  malwarebazaar: 6 * 60 * 60 * 1000,
  threatfox: 6 * 60 * 60 * 1000,
  openphish: 6 * 60 * 60 * 1000,
  tor_exit: 12 * 60 * 60 * 1000,
};

export const CORPUS_SOURCE_URL: Record<PlatformCorpusId, string> = {
  feodo: "https://feodotracker.abuse.ch/downloads/ipblocklist.json",
  urlhaus: "https://urlhaus.abuse.ch/downloads/text_online/",
  malwarebazaar: "https://bazaar.abuse.ch/export/txt/sha256/recent/",
  threatfox: "https://threatfox.abuse.ch/export/json/recent/",
  openphish:
    "https://raw.githubusercontent.com/openphish/public_feed/refs/heads/main/feed.txt",
  tor_exit: "https://check.torproject.org/torbulkexitlist",
};

export const CORPUS_DISPLAY_NAME: Record<PlatformCorpusId, string> = {
  feodo: "abuse.ch Feodo Tracker",
  urlhaus: "abuse.ch URLhaus",
  malwarebazaar: "abuse.ch MalwareBazaar",
  threatfox: "abuse.ch ThreatFox",
  openphish: "OpenPhish",
  tor_exit: "Tor Project exit list",
};

/** Corpus id → the enrichment kind (and thus seeded Source) its claims attribute
 *  to. This is the forward of `corporaForEnrichmentKind` and the link that lets a
 *  `corpus:<id>:...` externalId resolve through `kindFromClaimExternalId` into
 *  scored evidence. abuse.ch is one Source (`src_abuse_ch`) across its four feeds;
 *  that id is an ORACLE_SOURCE_ID, so mapping it here is what finally gives the
 *  oracle abuse.ch leakage-strip something to strip. */
export const CORPUS_ID_TO_KIND: Record<PlatformCorpusId, IntegrationKind> = {
  feodo: "abuse_ch",
  urlhaus: "abuse_ch",
  malwarebazaar: "abuse_ch",
  threatfox: "abuse_ch",
  openphish: "openphish",
  tor_exit: "tor_exit",
};

/** Which Class A corpora can answer a given enrichment kind + indicator type. */
export function corporaForEnrichmentKind(
  kind: IntegrationKind,
  indicatorType: IndicatorType
): PlatformCorpusId[] {
  if (kind === "openphish") {
    return indicatorType === "domain" || indicatorType === "url" ? ["openphish"] : [];
  }
  if (kind === "tor_exit") {
    return indicatorType === "ip" ? ["tor_exit"] : [];
  }
  if (kind === "abuse_ch") {
    switch (indicatorType) {
      case "ip":
        return ["feodo", "threatfox"];
      case "domain":
        return ["threatfox", "urlhaus"];
      case "url":
        return ["urlhaus", "threatfox"];
      case "hash_sha256":
      case "hash_md5":
        return ["malwarebazaar", "threatfox"];
      default:
        return [];
    }
  }
  return [];
}

export function isCorpusBackedEnrichmentKind(kind: IntegrationKind): boolean {
  return kind === "abuse_ch" || kind === "openphish" || kind === "tor_exit";
}

export type CorpusMemberRow = {
  valueKind: string;
  value: string;
  firstSeen?: Date | null;
  metadata?: Record<string, unknown> | null;
};
