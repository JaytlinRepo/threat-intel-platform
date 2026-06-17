// Indicator tag library — seeded from open-source taxonomies (MISP galaxies,
// MITRE ATT&CK motifs, OTX-style community labels) plus tenant vocabulary from
// existing indicator tags. Powers typeahead when analysts add tags.

import type { Indicator } from "./types";
import { normalizeIndicatorTag } from "./indicator-curation";

export type TagLibraryOrigin =
  | "platform"
  | "tenant"
  | "misp"
  | "mitre"
  | "otx"
  | "abuse-ch";

export interface TagLibraryEntry {
  tag: string;
  /** Human label when it differs from the normalized slug. */
  label?: string;
  origin: TagLibraryOrigin;
  category?: string;
}

/** Curated open-source–aligned starter set (not fetched live in the prototype). */
export const OPEN_SOURCE_TAG_LIBRARY: TagLibraryEntry[] = [
  // MITRE ATT&CK–style technique motifs
  { tag: "initial-access", origin: "mitre", category: "technique" },
  { tag: "execution", origin: "mitre", category: "technique" },
  { tag: "persistence", origin: "mitre", category: "technique" },
  { tag: "privilege-escalation", origin: "mitre", category: "technique" },
  { tag: "defense-evasion", origin: "mitre", category: "technique" },
  { tag: "credential-access", origin: "mitre", category: "technique" },
  { tag: "discovery", origin: "mitre", category: "technique" },
  { tag: "lateral-movement", origin: "mitre", category: "technique" },
  { tag: "collection", origin: "mitre", category: "technique" },
  { tag: "command-and-control", origin: "mitre", category: "technique" },
  { tag: "exfiltration", origin: "mitre", category: "technique" },
  { tag: "impact", origin: "mitre", category: "technique" },
  { tag: "beacon", origin: "mitre", category: "technique" },
  { tag: "phishing", origin: "mitre", category: "technique" },
  { tag: "spearphishing", origin: "mitre", category: "technique" },
  // MISP galaxy–style threat actors (normalized slugs)
  { tag: "apt29", label: "APT29", origin: "misp", category: "threat-actor" },
  { tag: "apt28", label: "APT28", origin: "misp", category: "threat-actor" },
  { tag: "lazarus", origin: "misp", category: "threat-actor" },
  { tag: "fin7", label: "FIN7", origin: "misp", category: "threat-actor" },
  { tag: "ta505", label: "TA505", origin: "misp", category: "threat-actor" },
  { tag: "volt-typhoon", origin: "misp", category: "threat-actor" },
  { tag: "nobelium", origin: "misp", category: "threat-actor" },
  // OTX / community malware & infra labels
  { tag: "c2", origin: "otx", category: "infrastructure" },
  { tag: "botnet", origin: "otx", category: "malware" },
  { tag: "ransomware", origin: "otx", category: "malware" },
  { tag: "loader", origin: "otx", category: "malware" },
  { tag: "dropper", origin: "otx", category: "malware" },
  { tag: "stealer", origin: "otx", category: "malware" },
  { tag: "rat", origin: "otx", category: "malware" },
  { tag: "banker", origin: "otx", category: "malware" },
  { tag: "icedid", origin: "otx", category: "malware-family" },
  { tag: "emotet", origin: "otx", category: "malware-family" },
  { tag: "qakbot", origin: "otx", category: "malware-family" },
  { tag: "trickbot", origin: "otx", category: "malware-family" },
  { tag: "typosquat", origin: "otx", category: "phishing" },
  { tag: "lookalike", origin: "otx", category: "phishing" },
  { tag: "smishing", origin: "otx", category: "phishing" },
  { tag: "fast-flux", origin: "otx", category: "infrastructure" },
  { tag: "scanning", origin: "otx", category: "activity" },
  { tag: "mass-scanner", origin: "otx", category: "activity" },
  // abuse.ch feed motifs
  { tag: "urlhaus", origin: "abuse-ch", category: "feed" },
  { tag: "malware-bazaar", origin: "abuse-ch", category: "feed" },
  { tag: "feodo", origin: "abuse-ch", category: "malware-family" },
  // Platform operational labels
  { tag: "staging", origin: "platform", category: "infrastructure" },
  { tag: "exfil", origin: "platform", category: "activity" },
  { tag: "lure", origin: "platform", category: "phishing" },
  { tag: "macro", origin: "platform", category: "delivery" },
  { tag: "false-positive", origin: "platform", category: "disposition" },
];

const ORIGIN_RANK: Record<TagLibraryOrigin, number> = {
  tenant: 0,
  platform: 1,
  misp: 2,
  mitre: 3,
  otx: 4,
  "abuse-ch": 5,
};

/** Tags already used on tenant indicators — surfaced first in predictions. */
export function tenantTagsFromIndicators(indicators: Indicator[]): TagLibraryEntry[] {
  const seen = new Set<string>();
  const out: TagLibraryEntry[] = [];
  for (const ind of indicators) {
    for (const raw of ind.tags) {
      const tag = normalizeIndicatorTag(raw);
      if (!tag || seen.has(tag)) continue;
      seen.add(tag);
      out.push({ tag, origin: "tenant", category: "tenant" });
    }
  }
  return out;
}

/** Merge open-source seed library with tenant vocabulary (tenant wins on dupes). */
export function buildTagLibrary(indicators: Indicator[] = []): TagLibraryEntry[] {
  const byTag = new Map<string, TagLibraryEntry>();
  for (const entry of OPEN_SOURCE_TAG_LIBRARY) {
    byTag.set(entry.tag, entry);
  }
  for (const entry of tenantTagsFromIndicators(indicators)) {
    byTag.set(entry.tag, entry);
  }
  return [...byTag.values()];
}

/** Active token when input may contain comma-separated pending tags. */
export function activeTagToken(input: string): string {
  const parts = input.split(/[,;]/);
  return normalizeIndicatorTag(parts[parts.length - 1] ?? "");
}

function matchScore(tag: string, query: string): number {
  if (!query) return -1;
  if (tag === query) return 100;
  if (tag.startsWith(query)) return 80 - (tag.length - query.length) * 0.1;
  const idx = tag.indexOf(query);
  if (idx >= 0) return 50 - idx * 0.5;
  return -1;
}

export function predictTags(
  input: string,
  options: {
    library: TagLibraryEntry[];
    exclude?: string[];
    limit?: number;
  }
): TagLibraryEntry[] {
  const query = activeTagToken(input);
  if (!query) return [];

  const exclude = new Set((options.exclude ?? []).map(normalizeIndicatorTag));
  const limit = options.limit ?? 8;

  return options.library
    .filter((entry) => !exclude.has(entry.tag))
    .map((entry) => ({ entry, score: matchScore(entry.tag, query) }))
    .filter((row) => row.score >= 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const rankA = ORIGIN_RANK[a.entry.origin];
      const rankB = ORIGIN_RANK[b.entry.origin];
      if (rankA !== rankB) return rankA - rankB;
      return a.entry.tag.localeCompare(b.entry.tag);
    })
    .slice(0, limit)
    .map((row) => row.entry);
}

export function originLabel(origin: TagLibraryOrigin): string {
  switch (origin) {
    case "tenant":
      return "Your org";
    case "misp":
      return "MISP";
    case "mitre":
      return "MITRE";
    case "otx":
      return "OTX";
    case "abuse-ch":
      return "abuse.ch";
    default:
      return "Platform";
  }
}
