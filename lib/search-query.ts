// §12 — search query as a structured object that the three search surfaces all
// edit. NL input → structured query; facet toggles → structured query; structured
// view → structured query. The structured query is the single source of truth.
//
// The "LLM translation" here is a deterministic pattern-match parser so the
// prototype stays self-contained — the prod surface would call out to a small
// model (gpt-4o-mini class per §12.5).

import type {
  ActivityClass,
  Evidence,
  Indicator,
  IndicatorType,
  SourceCategory,
} from "./types";
import type { Source } from "./types";
import {
  SCORE_FLOOR_CRITICAL,
  SCORE_FLOOR_HIGH,
  SCORE_FLOOR_MEDIUM,
} from "./scoring";

export interface StructuredQuery {
  /** Substring match on indicator value. */
  text?: string;
  types: IndicatorType[];
  activities: ActivityClass[];
  sourceCategories: SourceCategory[];
  /** "internal:true" filter — only internally-observed. */
  internalOnly?: boolean;
  /** "mass_scanner:true|false" filter. */
  massScanner?: boolean;
  /** "score:>=N" floor on the (provided) verdict score. */
  scoreMin?: number;
  /** "observed:[now-Nd TO now]" relative window in days. */
  observedWithinDays?: number;
  /** Free-form attempted match terms the parser couldn't bind to a field. */
  unboundTerms: string[];
}

export const EMPTY_QUERY: StructuredQuery = {
  types: [],
  activities: [],
  sourceCategories: [],
  unboundTerms: [],
};

export interface InterpretationResult {
  query: StructuredQuery;
  /** Confidence in the interpretation: "high", "medium", "low". */
  confidence: "high" | "medium" | "low";
  /** Per-input-token attribution for what the parser bound. */
  bindings: { token: string; boundTo: string }[];
  /** Ambiguities surfaced to the analyst (§12.4). */
  ambiguities: { token: string; options: string[] }[];
}

// ─────────────────────────────────────────────────────────────────────────────
// NL → structured query parser (deterministic; doc §12.4 fail-clearly contract)

const ACTIVITY_SYNONYMS: Record<string, ActivityClass> = {
  c2: "c2",
  beacon: "c2",
  beaconing: "c2",
  command: "c2",
  control: "c2",
  scan: "scanning",
  scans: "scanning",
  scanner: "scanning",
  scanning: "scanning",
  phishing: "phishing_infrastructure",
  phish: "phishing_infrastructure",
  credential: "credential_harvesting",
  harvesting: "credential_harvesting",
  exploit: "exploit_kit",
  exfil: "exfiltration",
  exfiltration: "exfiltration",
  lateral: "lateral_movement",
  movement: "lateral_movement",
};

const TYPE_SYNONYMS: Record<string, IndicatorType> = {
  ip: "ip",
  ips: "ip",
  domain: "domain",
  domains: "domain",
  url: "url",
  urls: "url",
  hash: "hash_sha256",
  hashes: "hash_sha256",
  sha256: "hash_sha256",
  md5: "hash_md5",
  email: "email",
  emails: "email",
};

const SOURCE_SYNONYMS: Record<string, SourceCategory> = {
  internal: "internal",
  feed: "feed",
  feeds: "feed",
  partner: "partner",
  partners: "partner",
  osint: "open_source",
  open: "open_source",
};

export function interpret(input: string): InterpretationResult {
  const raw = input.trim();
  if (!raw) {
    return {
      query: { ...EMPTY_QUERY },
      confidence: "high",
      bindings: [],
      ambiguities: [],
    };
  }

  const query: StructuredQuery = {
    types: [],
    activities: [],
    sourceCategories: [],
    unboundTerms: [],
  };
  const bindings: InterpretationResult["bindings"] = [];
  const ambiguities: InterpretationResult["ambiguities"] = [];

  const lower = raw.toLowerCase();
  const tokens = lower.split(/[\s,]+/).filter(Boolean);

  // Bind relative time windows
  const sevenDay = /(last\s+)?(week|7\s*d(ays?)?)/.exec(lower);
  const twentyFourHour = /(last\s+)?(day|24\s*h(ours?)?|today)/.exec(lower);
  const thirtyDay = /(last\s+)?(month|30\s*d(ays?)?)/.exec(lower);
  if (twentyFourHour) {
    query.observedWithinDays = 1;
    bindings.push({ token: twentyFourHour[0], boundTo: "observed:[now-1d TO now]" });
  } else if (sevenDay) {
    query.observedWithinDays = 7;
    bindings.push({ token: sevenDay[0], boundTo: "observed:[now-7d TO now]" });
  } else if (thirtyDay) {
    query.observedWithinDays = 30;
    bindings.push({ token: thirtyDay[0], boundTo: "observed:[now-30d TO now]" });
  }

  // Score floors — align with 0..1000 bucket thresholds
  if (/critical/.test(lower)) {
    query.scoreMin = SCORE_FLOOR_CRITICAL;
    bindings.push({ token: "critical", boundTo: `score:>=${SCORE_FLOOR_CRITICAL}` });
  } else if (/high\s*(confidence|score)/.test(lower)) {
    query.scoreMin = SCORE_FLOOR_HIGH;
    bindings.push({ token: "high confidence", boundTo: `score:>=${SCORE_FLOOR_HIGH}` });
  } else if (/medium/.test(lower)) {
    query.scoreMin = SCORE_FLOOR_MEDIUM;
    bindings.push({ token: "medium", boundTo: `score:>=${SCORE_FLOOR_MEDIUM}` });
  }

  // Internal observation
  if (/internal(ly)?\s*(observed|seen|hits?)?/.test(lower) || /in\s*environment/.test(lower)) {
    query.internalOnly = true;
    bindings.push({ token: "internally observed", boundTo: "internal:true" });
  }

  // Mass scanner — "without scanners" / "no mass scanner" / "mass scanners"
  if (/(without|no|not)\s+(mass\s*)?scan/.test(lower)) {
    query.massScanner = false;
    bindings.push({ token: "no mass scanners", boundTo: "mass_scanner:false" });
  } else if (/mass\s*scan/.test(lower)) {
    query.massScanner = true;
    bindings.push({ token: "mass scanners", boundTo: "mass_scanner:true" });
  }

  // Activities, types, source categories — token-by-token
  for (const t of tokens) {
    // Strip punctuation
    const tok = t.replace(/[^a-z0-9_]/g, "");
    if (!tok) continue;
    if (ACTIVITY_SYNONYMS[tok]) {
      const v = ACTIVITY_SYNONYMS[tok];
      if (!query.activities.includes(v)) {
        query.activities.push(v);
        bindings.push({ token: tok, boundTo: `activity:${v}` });
      }
      continue;
    }
    if (TYPE_SYNONYMS[tok]) {
      const v = TYPE_SYNONYMS[tok];
      if (!query.types.includes(v)) {
        query.types.push(v);
        bindings.push({ token: tok, boundTo: `type:${v}` });
      }
      continue;
    }
    if (SOURCE_SYNONYMS[tok]) {
      const v = SOURCE_SYNONYMS[tok];
      if (!query.sourceCategories.includes(v)) {
        query.sourceCategories.push(v);
        bindings.push({ token: tok, boundTo: `source.category:${v}` });
      }
      continue;
    }
    // Ambiguous: "tor" could be a tag, exit-node, or campaign name
    if (tok === "tor") {
      ambiguities.push({
        token: "tor",
        options: ["tag:tor", "exit-node classification", "campaign named TOR"],
      });
      continue;
    }
    // Otherwise — unbound token
    if (tok.length > 2 && !["the", "and", "in", "is", "of", "to", "with", "from", "for", "a", "an", "all", "any"].includes(tok)) {
      query.unboundTerms.push(tok);
    }
  }

  // Heuristic: anything that looks like an IPv4 / domain / hash → text search
  const ipMatch = raw.match(/\b\d{1,3}(\.\d{1,3}){3}\b/);
  const domainMatch = raw.match(/\b[a-z0-9-]+\.[a-z]{2,}\b/);
  const hashMatch = raw.match(/\b[a-f0-9]{32,}\b/);
  if (ipMatch) {
    query.text = ipMatch[0];
    bindings.push({ token: ipMatch[0], boundTo: `value:${ipMatch[0]}` });
  } else if (hashMatch) {
    query.text = hashMatch[0];
    bindings.push({ token: hashMatch[0], boundTo: `value:${hashMatch[0]}` });
  } else if (domainMatch) {
    query.text = domainMatch[0];
    bindings.push({ token: domainMatch[0], boundTo: `value:${domainMatch[0]}` });
  }

  // Confidence — high if we bound at least one structural field; low if all tokens were unbound
  const boundCount = bindings.length;
  const totalSignificant = boundCount + query.unboundTerms.length + ambiguities.length;
  const confidence: "high" | "medium" | "low" =
    boundCount === 0
      ? "low"
      : boundCount / Math.max(1, totalSignificant) >= 0.6
      ? "high"
      : "medium";

  return { query, confidence, bindings, ambiguities };
}

// ─────────────────────────────────────────────────────────────────────────────
// Render the structured query back to the doc's field:value syntax

export function renderQuery(q: StructuredQuery): string {
  const parts: string[] = [];
  if (q.text) parts.push(`value:${q.text}`);
  for (const t of q.types) parts.push(`type:${t}`);
  for (const a of q.activities) parts.push(`activity:${a}`);
  for (const s of q.sourceCategories) parts.push(`source.category:${s}`);
  if (q.internalOnly) parts.push("internal:true");
  if (q.massScanner !== undefined) parts.push(`mass_scanner:${q.massScanner}`);
  if (q.scoreMin !== undefined) parts.push(`score:>=${q.scoreMin}`);
  if (q.observedWithinDays !== undefined) {
    parts.push(`observed:[now-${q.observedWithinDays}d TO now]`);
  }
  return parts.join(" AND ");
}

// ─────────────────────────────────────────────────────────────────────────────
// Execute structured query against the in-memory indicator set

export function executeQuery(
  q: StructuredQuery,
  indicators: Indicator[],
  evidence: Evidence[],
  sources: Record<string, Source>
): Indicator[] {
  const evidenceByIndicator = new Map<string, Evidence[]>();
  for (const ev of evidence) {
    if (ev.subjectKind !== "indicator") continue;
    const arr = evidenceByIndicator.get(ev.subjectId) ?? [];
    arr.push(ev);
    evidenceByIndicator.set(ev.subjectId, arr);
  }

  return indicators.filter((i) => {
    if (q.text && !i.value.toLowerCase().includes(q.text.toLowerCase())) return false;
    if (q.types.length > 0 && !q.types.includes(i.type)) return false;
    if (q.activities.length > 0 && !q.activities.includes(i.activityClass)) return false;
    if (q.internalOnly && !i.internalObservation) return false;
    if (q.massScanner !== undefined && i.isMassScanner !== q.massScanner) return false;
    if (q.observedWithinDays !== undefined) {
      const cutoff = Date.now() - q.observedWithinDays * 24 * 3600 * 1000;
      if (new Date(i.createdAt).getTime() < cutoff) return false;
    }
    if (q.sourceCategories.length > 0) {
      const ev = evidenceByIndicator.get(i.id) ?? [];
      const cats = new Set(ev.map((e) => sources[e.sourceId]?.category).filter(Boolean));
      if (!q.sourceCategories.some((c) => cats.has(c))) return false;
    }
    return true;
  });
}
