import type { ActivityClass } from "@/lib/types";

export type ActivityTagSuggestion = {
  id: ActivityClass;
  label: string;
  keywords: string[];
};

/** Canonical activity labels + search keywords for autocomplete. */
export const ACTIVITY_TAG_SUGGESTIONS: ActivityTagSuggestion[] = [
  { id: "c2", label: "C2 / beaconing", keywords: ["c2", "beacon", "beaconing", "command and control", "cnc"] },
  { id: "scanning", label: "Scanning", keywords: ["scan", "scanner", "port scan", "recon"] },
  {
    id: "phishing_infrastructure",
    label: "Phishing infrastructure",
    keywords: ["phish", "phishing", "credential lure", "smish"],
  },
  { id: "exploit_kit", label: "Exploit kit", keywords: ["exploit", "ek", "drive-by"] },
  {
    id: "credential_harvesting",
    label: "Credential harvesting",
    keywords: ["credential", "harvest", "login", "password"],
  },
  {
    id: "malware_distribution",
    label: "Malware distribution",
    keywords: ["malware", "payload", "dropper", "loader"],
  },
  { id: "lateral_movement", label: "Lateral movement", keywords: ["lateral", "pivot", "rdp", "smb"] },
  { id: "exfiltration", label: "Exfiltration", keywords: ["exfil", "data theft", "upload"] },
  { id: "ddos", label: "DDoS", keywords: ["ddos", "dos", "flood"] },
  { id: "unknown", label: "Unknown", keywords: ["unknown", "unsure", "unclear"] },
];

const SUGGESTION_BY_LABEL = new Map(
  ACTIVITY_TAG_SUGGESTIONS.map((s) => [s.label.toLowerCase(), s])
);
const SUGGESTION_BY_ID = new Map(ACTIVITY_TAG_SUGGESTIONS.map((s) => [s.id, s]));

export function normalizeActivityTag(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

function suggestionScore(suggestion: ActivityTagSuggestion, query: string): number {
  const q = query.toLowerCase();
  if (!q) return 1;
  if (suggestion.label.toLowerCase().startsWith(q)) return 100;
  if (suggestion.label.toLowerCase().includes(q)) return 80;
  if (suggestion.id.includes(q.replace(/\s+/g, "_"))) return 70;
  if (suggestion.keywords.some((k) => k.startsWith(q))) return 60;
  if (suggestion.keywords.some((k) => k.includes(q))) return 40;
  return 0;
}

export function filterActivityTagSuggestions(
  query: string,
  selected: string[]
): ActivityTagSuggestion[] {
  const selectedLower = new Set(selected.map((t) => t.toLowerCase()));
  const q = normalizeActivityTag(query);

  return ACTIVITY_TAG_SUGGESTIONS.filter((s) => !selectedLower.has(s.label.toLowerCase()))
    .map((s) => ({ suggestion: s, score: suggestionScore(s, q) }))
    .filter((row) => row.score > 0 || !q)
    .sort((a, b) => b.score - a.score || a.suggestion.label.localeCompare(b.suggestion.label))
    .slice(0, 8)
    .map((row) => row.suggestion);
}

export function resolveActivityClassFromTags(tags: string[]): ActivityClass {
  for (const tag of tags) {
    const normalized = normalizeActivityTag(tag).toLowerCase();
    const byLabel = SUGGESTION_BY_LABEL.get(normalized);
    if (byLabel) return byLabel.id;
    const byId = SUGGESTION_BY_ID.get(normalized.replace(/\s+/g, "_") as ActivityClass);
    if (byId) return byId.id;
    const keywordMatch = ACTIVITY_TAG_SUGGESTIONS.find((s) =>
      s.keywords.some((k) => k === normalized || normalized.includes(k))
    );
    if (keywordMatch) return keywordMatch.id;
  }
  return tags.length > 0 ? "unknown" : "unknown";
}

export function activityTagsForDraft(tags: string[]): string[] {
  return Array.from(
    new Map(
      tags
        .map(normalizeActivityTag)
        .filter(Boolean)
        .map((tag) => {
          const canonical = SUGGESTION_BY_LABEL.get(tag.toLowerCase());
          return [tag.toLowerCase(), canonical?.label ?? tag] as const;
        })
    ).values()
  );
}
