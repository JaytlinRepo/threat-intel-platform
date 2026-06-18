// Human-facing descriptions of structured search — analysts see plain language,
// not field:value syntax. Deterministic (no LLM).

import type { ActivityClass, IndicatorType, SourceCategory } from "./types";
import type { InterpretationResult, StructuredQuery } from "./search-query";
import { SCORE_FLOOR_CRITICAL, SCORE_FLOOR_HIGH, SCORE_FLOOR_MEDIUM } from "./scoring";
import { THREAT_GROUP_VOCAB } from "./search-vocabulary";

const THREAT_GROUP_LABEL: Record<string, string> = Object.fromEntries(
  THREAT_GROUP_VOCAB.map((g) => [g.id, g.phrases[0]?.toUpperCase() ?? g.id])
);

const TYPE_LABEL: Record<IndicatorType, string> = {
  ip: "IP addresses",
  domain: "domains",
  url: "URLs",
  hash_sha256: "SHA-256 hashes",
  hash_md5: "MD5 hashes",
  email: "email addresses",
};

const ACTIVITY_LABEL: Record<string, string> = {
  c2: "C2 / beaconing",
  scanning: "scanning",
  phishing_infrastructure: "phishing infrastructure",
  credential_harvesting: "credential harvesting",
  malware_distribution: "malware distribution",
  exploit_kit: "exploit kits",
  lateral_movement: "lateral movement",
  exfiltration: "exfiltration",
  ddos: "DDoS",
  unknown: "unclassified activity",
};

const SOURCE_LABEL: Record<SourceCategory, string> = {
  internal: "internal sources",
  feed: "commercial feeds",
  partner: "partner shares",
  open_source: "open-source intel",
  human: "analyst submissions",
  vendor: "vendor enrichment",
};

function scoreLabel(min: number): string {
  if (min === SCORE_FLOOR_CRITICAL) return "Critical severity";
  if (min === SCORE_FLOOR_HIGH) return "High severity";
  if (min === SCORE_FLOOR_MEDIUM) return "Medium severity or above";
  return `Score ≥ ${min}`;
}

function windowLabel(days: number): string {
  if (days === 1) return "Seen in the last 24 hours";
  if (days === 7) return "Seen in the last week";
  if (days === 30) return "Seen in the last 30 days";
  return `Seen in the last ${days} days`;
}

function scoreMaxLabel(max: number): string {
  return `Score ≤ ${max}`;
}

const STATE_LABEL: Record<string, string> = {
  published: "Published",
  provisional: "Provisional",
  deprecated: "Deprecated",
};

/** Plain-language filter chips for a structured query. */
export function describeStructuredQuery(q: StructuredQuery): string[] {
  const chips: string[] = [];
  if (q.text) chips.push(`Contains “${q.text}”`);
  for (const t of q.types) chips.push(TYPE_LABEL[t] ?? t);
  for (const a of q.activities) chips.push(ACTIVITY_LABEL[a] ?? a.replace(/_/g, " "));
  for (const s of q.sourceCategories) chips.push(SOURCE_LABEL[s] ?? s);
  for (const st of q.states) chips.push(STATE_LABEL[st] ?? st);
  if (q.internalOnly) chips.push("Observed in your environment");
  if (q.massScanner === true) chips.push("Mass scanners only");
  if (q.massScanner === false) chips.push("Excluding mass scanners");
  if (q.scoreMin !== undefined) chips.push(scoreLabel(q.scoreMin));
  if (q.scoreMax !== undefined) chips.push(scoreMaxLabel(q.scoreMax));
  if (q.observedWithinDays !== undefined) chips.push(windowLabel(q.observedWithinDays));
  for (const id of q.threatGroupIds) {
    chips.push(THREAT_GROUP_LABEL[id] ?? id);
  }
  for (const tag of q.tags) chips.push(`Tag: ${tag}`);
  return chips;
}

/** Live result count line for search understanding UI. */
export function searchMatchCountLine(count: number, loading?: boolean): string {
  if (loading) return "Counting matches…";
  if (count === 0) return "No indicators match yet";
  return `${count} indicator${count === 1 ? "" : "s"} match`;
}

const ENTITY_LABEL: Record<string, string> = {
  "/workbench/groups": "group",
  "/workbench/campaigns": "campaign",
  "/workbench/cases": "case",
  "/workbench/events": "event",
  "/workbench/watchlists": "watchlist",
};

export function entityMatchCountLine(
  tab: string,
  count: number,
  loading?: boolean
): string {
  const noun = ENTITY_LABEL[tab] ?? "result";
  if (loading) return "Counting matches…";
  if (count === 0) return `No ${noun}s match yet`;
  return `${count} ${noun}${count === 1 ? "" : "s"} match`;
}

/** One-line summary for the search bar area. */
export function interpretationHeadline(input: string, result: InterpretationResult): string | null {
  const chips = describeStructuredQuery(result.query);
  if (chips.length === 0) return null;
  if (result.confidence === "low" && !result.query.text) {
    return "I couldn't map that to filters — try rephrasing or pick facets on the left.";
  }
  const trimmed = input.trim();
  if (trimmed && chips.length === 1 && result.query.text === trimmed) {
    return `Looking for indicators matching “${trimmed}”`;
  }
  return `Looking for ${chips.join(" · ")}`;
}

/** Human label for a single parser binding (replaces field:value in the UI). */
export function humanizeBinding(boundTo: string): string {
  if (boundTo.startsWith("value:")) return `Contains “${boundTo.slice(6)}”`;
  if (boundTo.startsWith("type:")) {
    const raw = boundTo.slice(5) as IndicatorType;
    return TYPE_LABEL[raw] ?? raw;
  }
  if (boundTo.startsWith("activity:")) {
    const raw = boundTo.slice(9);
    return ACTIVITY_LABEL[raw] ?? raw.replace(/_/g, " ");
  }
  if (boundTo.startsWith("source.category:")) {
    const raw = boundTo.slice(16) as SourceCategory;
    return SOURCE_LABEL[raw] ?? raw;
  }
  if (boundTo === "internal:true") return "Observed in your environment";
  if (boundTo === "mass_scanner:true") return "Mass scanners only";
  if (boundTo === "mass_scanner:false") return "Excluding mass scanners";
  const score = /^score:>=(\d+)$/.exec(boundTo);
  if (score) return scoreLabel(Number(score[1]));
  const scoreMax = /^score:<=(\d+)$/.exec(boundTo);
  if (scoreMax) return scoreMaxLabel(Number(scoreMax[1]));
  if (boundTo.startsWith("state:")) {
    const st = boundTo.slice(6);
    return STATE_LABEL[st] ?? st;
  }
  const observed = /^observed:\[now-(\d+)d TO now\]$/.exec(boundTo);
  if (observed) return windowLabel(Number(observed[1]));
  return boundTo;
}

/** Chip label for removable active filters (facet panel). */
export function typeFilterLabel(t: IndicatorType): string {
  return TYPE_LABEL[t] ?? t;
}

export function activityFilterLabel(a: string): string {
  return ACTIVITY_LABEL[a] ?? a.replace(/_/g, " ");
}

export function sourceFilterLabel(s: SourceCategory): string {
  return SOURCE_LABEL[s] ?? s;
}

export function scoreFilterLabel(min: number): string {
  return scoreLabel(min);
}

export function scoreMaxFilterLabel(max: number): string {
  return scoreMaxLabel(max);
}

export function stateFilterLabel(st: string): string {
  return STATE_LABEL[st] ?? st;
}

export function windowFilterLabel(days: number): string {
  return windowLabel(days);
}

/** Chip label for removable active filters (facet panel). */
export function filterChipLabel(q: StructuredQuery, key: string): string {
  if (key === "text" && q.text) return `“${q.text}”`;
  if (key.startsWith("type:")) {
    const t = key.slice(5) as IndicatorType;
    return TYPE_LABEL[t] ?? t;
  }
  if (key.startsWith("activity:")) {
    const a = key.slice(9);
    return ACTIVITY_LABEL[a] ?? a.replace(/_/g, " ");
  }
  if (key.startsWith("source:")) {
    const s = key.slice(7) as SourceCategory;
    return SOURCE_LABEL[s] ?? s;
  }
  if (key === "internal") return "In your environment";
  if (key === "mass:false") return "No mass scanners";
  if (key === "mass:true") return "Mass scanners";
  if (key === "score" && q.scoreMin !== undefined) return scoreLabel(q.scoreMin);
  if (key === "scoreMax" && q.scoreMax !== undefined) return scoreMaxLabel(q.scoreMax);
  if (key.startsWith("state:")) {
    const st = key.slice(6);
    return STATE_LABEL[st] ?? st;
  }
  if (key === "window" && q.observedWithinDays !== undefined) return windowLabel(q.observedWithinDays);
  return key;
}
