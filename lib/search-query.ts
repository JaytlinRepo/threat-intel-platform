// §12 — search query as a structured object that the three search surfaces all
// edit. NL input → structured query; facet toggles → structured query; structured
// view → structured query. The structured query is the single source of truth.
//
// The deterministic parser handles most NL queries locally; ambiguous input
// refines via Azure OpenAI when configured (see lib/search-interpret-llm.ts).

import type {
  ActivityClass,
  Evidence,
  Indicator,
  IndicatorState,
  IndicatorType,
  SourceCategory,
} from "./types";
import type { Source } from "./types";
import { computeIndicatorVerdict } from "./indicator-verdict";
import {
  SCORE_FLOOR_CRITICAL,
  SCORE_FLOOR_HIGH,
  SCORE_FLOOR_MEDIUM,
} from "./scoring";
import { bindVocabulary, stripIndicatorVocabularyPhrases } from "./search-vocabulary";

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
  /** "score:<=N" ceiling on the verdict score. */
  scoreMax?: number;
  /** "state:published|provisional|deprecated" lifecycle filter. */
  states: IndicatorState[];
  /** "observed:[now-Nd TO now]" relative window in days. */
  observedWithinDays?: number;
  /** Threat group attribution (resolved from actor names / aliases). */
  threatGroupIds: string[];
  /** Indicator tags (normalized slugs). */
  tags: string[];
  /** Free-form attempted match terms the parser couldn't bind to a field. */
  unboundTerms: string[];
}

export const EMPTY_QUERY: StructuredQuery = {
  types: [],
  activities: [],
  sourceCategories: [],
  states: [],
  threatGroupIds: [],
  tags: [],
  unboundTerms: [],
};

export function isEmptyStructuredQuery(q: StructuredQuery): boolean {
  return (
    !q.text &&
    q.types.length === 0 &&
    q.activities.length === 0 &&
    q.sourceCategories.length === 0 &&
    q.states.length === 0 &&
    !q.internalOnly &&
    q.massScanner === undefined &&
    q.scoreMin === undefined &&
    q.scoreMax === undefined &&
    q.observedWithinDays === undefined &&
    q.threatGroupIds.length === 0 &&
    q.tags.length === 0
  );
}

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
  malware: "malware_distribution",
  distribution: "malware_distribution",
};

const NL_STOP_WORDS = new Set([
  "a",
  "an",
  "all",
  "and",
  "want",
  "wanted",
  "need",
  "needed",
  "like",
  "just",
  "please",
  "looking",
  "everything",
  "anything",
  "some",
  "any",
  "are",
  "day",
  "days",
  "environment",
  "estate",
  "for",
  "from",
  "get",
  "have",
  "in",
  "indicators",
  "indicator",
  "iocs",
  "ioc",
  "is",
  "last",
  "list",
  "me",
  "month",
  "network",
  "of",
  "or",
  "our",
  "my",
  "past",
  "recent",
  "recently",
  "related",
  "associated",
  "linked",
  "saw",
  "see",
  "seen",
  "show",
  "that",
  "the",
  "this",
  "these",
  "those",
  "to",
  "traffic",
  "we",
  "week",
  "weeks",
  "what",
  "with",
  "find",
  "search",
  "filter",
  "query",
  "give",
  "can",
  "could",
  "here",
  "on",
  "do",
  "does",
  "been",
  "were",
  "was",
  // Question / conversational words — the agent passes full questions through
  // this interpreter; none of these are ever meaningful value substrings.
  "which",
  "who",
  "how",
  "why",
  "where",
  "when",
  "should",
  "would",
  "will",
  "look",
  "first",
  "tied",
  "tell",
  "about",
  "into",
  "than",
  "then",
  "them",
  "they",
  "you",
  "your",
  "did",
]);

/** Remove phrase regions already bound to structured fields before tokenizing. */
function stripConsumedPhrases(normalized: string): string {
  return normalized
    .replace(/\bi\s+want(ed)?\s+(all\s+)?/g, " ")
    .replace(/\b(show|list|find|get)\s+me\s+(all\s+)?/g, " ")
    .replace(/\b(give|fetch)\s+me\s+(all\s+)?/g, " ")
    .replace(/command\s+and\s+control/g, " ")
    .replace(/c\s*&\s*c/g, " ")
    .replace(/\bc2[-\s]?related\b/g, " ")
    .replace(/(last|past)\s+(24\s*h(ours?)?|day)|today|last\s+night/g, " ")
    .replace(/(last|past|this)\s+(week|7\s*d(ays?)?)/g, " ")
    .replace(/(last|past)\s+(month|30\s*d(ays?)?)/g, " ")
    .replace(/\brecent(ly)?\b/g, " ")
    .replace(/internally\s*(observed|seen|hit|hits)?/g, " ")
    .replace(/in\s+(our|my)\s+(network|environment|estate)/g, " ")
    .replace(/we('ve|\s+have)?\s+(seen|saw)/g, " ")
    .replace(/seen\s+in\s+(our|my)(\s+(network|environment|estate))?/g, " ")
    .replace(/(without|no|not|exclude)\s+(mass\s*)?(scanner|scan|noise)/g, " ")
    .replace(/mass\s*scan\w*/g, " ")
    .replace(/(?:scores?|confidence|risk)\s+(?:lower|less)\s+than\s+\d{2,4}\b/g, " ")
    .replace(/(?:scores?|confidence|risk)\s+(?:below|under)\s+\d{2,4}\b/g, " ")
    .replace(/\b(provisional|published|deprecated)\b/g, " ")
    .replace(/(?:scores?|confidence|risk)\s+(?:higher|greater)\s+than\s+\d{2,4}\b/g, " ")
    .replace(/(?:scores?|confidence|risk)\s+(?:above|over|at\s+least)\s+\d{2,4}\b/g, " ")
    .replace(/(?:above|over|at\s+least|>=?)\s*\d{2,4}\b/g, " ")
    .replace(/high\s*(confidence|risk|score|severity)|high-risk|high-severity/g, " ")
    .replace(/critical(\s+confidence|\s+severity)?/g, " ")
    .replace(/medium(\s+confidence|\s+severity)?/g, " ")
    .replace(/\b(open|show|view)\s+(that|this|the|it)\s+(indicator|ioc)\b/g, " ")
    .replace(/\b(open|show|view)\s+(indicator|ioc)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function hasStructuralFilters(query: StructuredQuery): boolean {
  return (
    query.types.length > 0 ||
    query.activities.length > 0 ||
    query.sourceCategories.length > 0 ||
    query.internalOnly === true ||
    query.massScanner !== undefined ||
    query.scoreMin !== undefined ||
    query.scoreMax !== undefined ||
    query.states.length > 0 ||
    query.observedWithinDays !== undefined ||
    query.threatGroupIds.length > 0 ||
    query.tags.length > 0
  );
}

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

/** True when the input uses field:value / AND syntax rather than free-form NL. */
export function looksStructured(input: string): boolean {
  return /(?:^|\s)(type|activity|source\.category|value|internal|mass_scanner|score|state|observed|threat_group|tag):/.test(
    input
  );
}

/** Split a query into segments on commas or AND. */
function splitQuerySegments(input: string): string[] {
  return input
    .split(/\s*,\s*|\s+AND\s+/i)
    .map((s) => s.trim())
    .filter(Boolean);
}

function mergeStructuredQuery(into: StructuredQuery, from: StructuredQuery) {
  for (const t of from.types) {
    if (!into.types.includes(t)) into.types.push(t);
  }
  for (const a of from.activities) {
    if (!into.activities.includes(a)) into.activities.push(a);
  }
  for (const c of from.sourceCategories) {
    if (!into.sourceCategories.includes(c)) into.sourceCategories.push(c);
  }
  for (const u of from.unboundTerms) {
    if (!into.unboundTerms.includes(u)) into.unboundTerms.push(u);
  }
  if (from.text) into.text = from.text;
  if (from.internalOnly) into.internalOnly = true;
  if (from.massScanner !== undefined) into.massScanner = from.massScanner;
  if (from.scoreMin !== undefined) into.scoreMin = from.scoreMin;
  if (from.scoreMax !== undefined) into.scoreMax = from.scoreMax;
  for (const st of from.states) {
    if (!into.states.includes(st)) into.states.push(st);
  }
  if (from.observedWithinDays !== undefined) into.observedWithinDays = from.observedWithinDays;
  for (const id of from.threatGroupIds) {
    if (!into.threatGroupIds.includes(id)) into.threatGroupIds.push(id);
  }
  for (const tag of from.tags) {
    if (!into.tags.includes(tag)) into.tags.push(tag);
  }
}

function isStructuredClause(clause: string): boolean {
  return /^(value:|type:|activity:|source\.category:|internal:|mass_scanner:|score:|state:|observed:|threat_group:|tag:)/i.test(
    clause
  );
}

function normalizeIndicatorType(raw: string): IndicatorType | undefined {
  const key = raw.toLowerCase().replace(/[^a-z0-9_]/g, "");
  return TYPE_SYNONYMS[key] ?? (key as IndicatorType);
}

function normalizeActivity(raw: string): ActivityClass | undefined {
  const key = raw.toLowerCase().replace(/[^a-z0-9_]/g, "");
  return ACTIVITY_SYNONYMS[key] ?? (key as ActivityClass);
}

function normalizeSourceCategory(raw: string): SourceCategory | undefined {
  const key = raw.toLowerCase().replace(/[^a-z0-9_]/g, "");
  return SOURCE_SYNONYMS[key] ?? (key as SourceCategory);
}

/** Parse one field:value clause (or multi-value type:/activity: clause). */
function parseStructuredClause(clause: string): StructuredQuery | null {
  const query: StructuredQuery = {
    types: [],
    activities: [],
    sourceCategories: [],
    states: [],
    threatGroupIds: [],
    tags: [],
    unboundTerms: [],
  };

  if (clause.startsWith("value:")) {
    query.text = clause.slice("value:".length);
    return query;
  }
  if (clause.startsWith("type:")) {
    for (const part of clause.slice("type:".length).split(/[\s,]+/).filter(Boolean)) {
      const t = normalizeIndicatorType(part);
      if (t && !query.types.includes(t)) query.types.push(t);
    }
    return query.types.length > 0 ? query : null;
  }
  if (clause.startsWith("activity:")) {
    for (const part of clause.slice("activity:".length).split(/[\s,]+/).filter(Boolean)) {
      const a = normalizeActivity(part);
      if (a && !query.activities.includes(a)) query.activities.push(a);
    }
    return query.activities.length > 0 ? query : null;
  }
  if (clause.startsWith("source.category:")) {
    for (const part of clause.slice("source.category:".length).split(/[\s,]+/).filter(Boolean)) {
      const c = normalizeSourceCategory(part);
      if (c && !query.sourceCategories.includes(c)) query.sourceCategories.push(c);
    }
    return query.sourceCategories.length > 0 ? query : null;
  }
  if (clause === "internal:true") {
    query.internalOnly = true;
    return query;
  }
  if (clause.startsWith("mass_scanner:")) {
    query.massScanner = clause.endsWith("true");
    return query;
  }
  const scoreMatch = /^score:>=(\d+)$/.exec(clause);
  if (scoreMatch) {
    query.scoreMin = Number(scoreMatch[1]);
    return query;
  }
  const scoreMaxMatch = /^score:<=(\d+)$/.exec(clause);
  if (scoreMaxMatch) {
    query.scoreMax = Number(scoreMaxMatch[1]);
    return query;
  }
  if (clause.startsWith("state:")) {
    for (const part of clause.slice("state:".length).split(/[\s,]+/).filter(Boolean)) {
      const st = part as IndicatorState;
      if (
        (st === "published" || st === "provisional" || st === "deprecated") &&
        !query.states.includes(st)
      ) {
        query.states.push(st);
      }
    }
    return query.states.length > 0 ? query : null;
  }
  const observedMatch = /^observed:\[now-(\d+)d TO now\]$/.exec(clause);
  if (observedMatch) {
    query.observedWithinDays = Number(observedMatch[1]);
    return query;
  }
  if (clause.startsWith("threat_group:")) {
    for (const part of clause.slice("threat_group:".length).split(/[\s,]+/).filter(Boolean)) {
      if (!query.threatGroupIds.includes(part)) query.threatGroupIds.push(part);
    }
    return query.threatGroupIds.length > 0 ? query : null;
  }
  if (clause.startsWith("tag:")) {
    for (const part of clause.slice("tag:".length).split(/[\s,]+/).filter(Boolean)) {
      const tag = part.toLowerCase();
      if (!query.tags.includes(tag)) query.tags.push(tag);
    }
    return query.tags.length > 0 ? query : null;
  }
  return null;
}

/** Parse the doc's field:value syntax into a structured query. */
export function parseStructuredQuery(input: string): StructuredQuery {
  const query: StructuredQuery = {
    types: [],
    activities: [],
    sourceCategories: [],
    states: [],
    threatGroupIds: [],
    tags: [],
    unboundTerms: [],
  };

  for (const clause of splitQuerySegments(input)) {
    const parsed = parseStructuredClause(clause);
    if (parsed) mergeStructuredQuery(query, parsed);
  }

  return query;
}

function interpretStructured(input: string): InterpretationResult {
  const query: StructuredQuery = {
    types: [],
    activities: [],
    sourceCategories: [],
    states: [],
    threatGroupIds: [],
    tags: [],
    unboundTerms: [],
  };
  const bindings: InterpretationResult["bindings"] = [];
  const ambiguities: InterpretationResult["ambiguities"] = [];

  for (const segment of splitQuerySegments(input)) {
    if (isStructuredClause(segment)) {
      const parsed = parseStructuredClause(segment);
      if (!parsed) continue;
      mergeStructuredQuery(query, parsed);
      const rendered = renderQuery(parsed);
      if (rendered) {
        for (const clause of rendered.split(" AND ")) {
          bindings.push({ token: segment, boundTo: clause });
        }
      }
      continue;
    }

    const fragment = interpretNaturalLanguage(segment);
    mergeStructuredQuery(query, fragment.query);
    bindings.push(...fragment.bindings);
    ambiguities.push(...fragment.ambiguities);
  }

  return { query, confidence: bindings.length > 0 ? "high" : "low", bindings, ambiguities };
}

function interpretNaturalLanguage(raw: string): InterpretationResult {
  const query: StructuredQuery = {
    types: [],
    activities: [],
    sourceCategories: [],
    states: [],
    threatGroupIds: [],
    tags: [],
    unboundTerms: [],
  };
  const bindings: InterpretationResult["bindings"] = [];
  const ambiguities: InterpretationResult["ambiguities"] = [];

  const lower = raw.toLowerCase().replace(/[’']/g, "'");

  // Multi-word phrases before tokenization
  if (/command\s+and\s+control|c\s*&\s*c|\bc2[-\s]?related\b/.test(lower)) {
    if (!query.activities.includes("c2")) {
      query.activities.push("c2");
      bindings.push({ token: "c2", boundTo: "activity:c2" });
    }
  }

  // Bind relative time windows
  const sevenDay = /(last|past|this)\s+(week|7\s*d(ays?)?)/.exec(lower);
  const twentyFourHour = /(last|past)\s+(24\s*h(ours?)?|day)|today|last\s+night/.exec(lower);
  const thirtyDay = /(last|past)\s+(month|30\s*d(ays?)?)/.exec(lower);
  const numericDays = /(last|past|within)\s+(\d+)\s*d(ays?)?\b/.exec(lower);
  const daysAgo = /(\d+)\s*d(ays?)?\s+ago\b/.exec(lower);
  const recent =
    /\brecent(ly)?\b/.test(lower) && !sevenDay && !twentyFourHour && !thirtyDay && !numericDays && !daysAgo;
  if (twentyFourHour) {
    query.observedWithinDays = 1;
    bindings.push({ token: twentyFourHour[0], boundTo: "observed:[now-1d TO now]" });
  } else if (sevenDay) {
    query.observedWithinDays = 7;
    bindings.push({ token: sevenDay[0], boundTo: "observed:[now-7d TO now]" });
  } else if (thirtyDay) {
    query.observedWithinDays = 30;
    bindings.push({ token: thirtyDay[0], boundTo: "observed:[now-30d TO now]" });
  } else if (numericDays) {
    query.observedWithinDays = Number(numericDays[2]);
    bindings.push({ token: numericDays[0], boundTo: `observed:[now-${numericDays[2]}d TO now]` });
  } else if (daysAgo) {
    query.observedWithinDays = Number(daysAgo[1]);
    bindings.push({ token: daysAgo[0], boundTo: `observed:[now-${daysAgo[1]}d TO now]` });
  } else if (recent) {
    query.observedWithinDays = 7;
    bindings.push({ token: "recently", boundTo: "observed:[now-7d TO now]" });
  }

  // Numeric score floors — "scores higher than 900", "above 700", "over 500"
  const scoreHigherThan =
    /(?:scores?|confidence|risk)\s+(?:higher|greater)\s+than\s+(\d{2,4})\b/.exec(lower);
  const scoreAbovePhrase =
    /(?:scores?|confidence|risk)\s+(?:above|over|at\s+least)\s+(\d{2,4})\b/.exec(lower);
  const thanScore =
    /(?:higher|greater|above|over|at\s+least)\s+than\s+(\d{2,4})\b/.exec(lower);
  const numericScore = /(?:above|over|at\s+least|>=?)\s*(\d{2,4})\b/.exec(lower);
  if (scoreHigherThan) {
    query.scoreMin = Number(scoreHigherThan[1]);
    bindings.push({ token: scoreHigherThan[0], boundTo: `score:>=${scoreHigherThan[1]}` });
  } else if (scoreAbovePhrase) {
    query.scoreMin = Number(scoreAbovePhrase[1]);
    bindings.push({ token: scoreAbovePhrase[0], boundTo: `score:>=${scoreAbovePhrase[1]}` });
  } else if (thanScore && /scores?|confidence|risk/.test(lower)) {
    query.scoreMin = Number(thanScore[1]);
    bindings.push({ token: thanScore[0], boundTo: `score:>=${thanScore[1]}` });
  } else if (numericScore) {
    query.scoreMin = Number(numericScore[1]);
    bindings.push({ token: numericScore[0], boundTo: `score:>=${numericScore[1]}` });
  } else if (/critical(\s+confidence|\s+severity)?/.test(lower)) {
    query.scoreMin = SCORE_FLOOR_CRITICAL;
    bindings.push({ token: "critical severity", boundTo: `score:>=${SCORE_FLOOR_CRITICAL}` });
  } else if (/high\s*(confidence|risk|score|severity)|high-risk|high-severity/.test(lower)) {
    query.scoreMin = SCORE_FLOOR_HIGH;
    bindings.push({ token: "high severity", boundTo: `score:>=${SCORE_FLOOR_HIGH}` });
  } else if (/medium(\s+confidence|\s+severity)?/.test(lower)) {
    query.scoreMin = SCORE_FLOOR_MEDIUM;
    bindings.push({ token: "medium severity", boundTo: `score:>=${SCORE_FLOOR_MEDIUM}` });
  }

  const scoreLowerThan =
    /(?:scores?|confidence|risk)\s+(?:lower|less)\s+than\s+(\d{2,4})\b/.exec(lower);
  const scoreBelowPhrase =
    /(?:scores?|confidence|risk)\s+(?:below|under)\s+(\d{2,4})\b/.exec(lower);
  const belowScore =
    /(?:lower|less)\s+than\s+(\d{2,4})\b/.exec(lower);
  if (query.scoreMin === undefined && scoreLowerThan) {
    query.scoreMax = Number(scoreLowerThan[1]);
    bindings.push({ token: scoreLowerThan[0], boundTo: `score:<=${scoreLowerThan[1]}` });
  } else if (query.scoreMin === undefined && scoreBelowPhrase) {
    query.scoreMax = Number(scoreBelowPhrase[1]);
    bindings.push({ token: scoreBelowPhrase[0], boundTo: `score:<=${scoreBelowPhrase[1]}` });
  } else if (query.scoreMin === undefined && belowScore && /scores?|confidence|risk/.test(lower)) {
    query.scoreMax = Number(belowScore[1]);
    bindings.push({ token: belowScore[0], boundTo: `score:<=${belowScore[1]}` });
  }

  if (/\bdeprecated\b/.test(lower)) {
    if (!query.states.includes("deprecated")) {
      query.states.push("deprecated");
      bindings.push({ token: "deprecated", boundTo: "state:deprecated" });
    }
  }
  if (/\bprovisional\b/.test(lower) && !/\bnon-?provisional\b/.test(lower)) {
    if (!query.states.includes("provisional")) {
      query.states.push("provisional");
      bindings.push({ token: "provisional", boundTo: "state:provisional" });
    }
  }
  if (/\bpublished\b/.test(lower) && !/\bunpublished\b/.test(lower)) {
    if (!query.states.includes("published")) {
      query.states.push("published");
      bindings.push({ token: "published", boundTo: "state:published" });
    }
  }

  // Internal observation
  if (
    /internally\s*(observed|seen|hit|hits)?/.test(lower) ||
    /in\s+(our|my)\s+(network|environment|estate)/.test(lower) ||
    /we('ve|\s+have)?\s+seen/.test(lower) ||
    /seen\s+in\s+(our|my)/.test(lower)
  ) {
    query.internalOnly = true;
    bindings.push({ token: "in your environment", boundTo: "internal:true" });
  }

  // Mass scanner
  if (/(without|no|not|exclude)\s+(mass\s*)?(scanner|scan|noise)/.test(lower)) {
    query.massScanner = false;
    bindings.push({ token: "excluding scanners", boundTo: "mass_scanner:false" });
  } else if (/mass\s*scan/.test(lower)) {
    query.massScanner = true;
    bindings.push({ token: "mass scanners", boundTo: "mass_scanner:true" });
  }

  const vocab = bindVocabulary(lower);
  for (const id of vocab.threatGroupIds) {
    if (!query.threatGroupIds.includes(id)) {
      query.threatGroupIds.push(id);
      bindings.push({ token: id, boundTo: `threat_group:${id}` });
    }
  }
  for (const tag of vocab.tags) {
    // §12.4 fail-clearly: "tor" is intentionally ambiguous (tag vs exit-node vs
    // campaign) — never silently bind it as a tag.
    if (tag === "tor") {
      if (!ambiguities.some((entry) => entry.token === "tor")) {
        ambiguities.push({
          token: "tor",
          options: ["tag:tor", "exit-node classification", "campaign named TOR"],
        });
      }
      continue;
    }
    if (!query.tags.includes(tag)) {
      query.tags.push(tag);
      bindings.push({ token: tag, boundTo: `tag:${tag}` });
    }
  }

  // Source categories — phrasing
  if (/\bpartner(\s+share)?\b/.test(lower)) {
    if (!query.sourceCategories.includes("partner")) {
      query.sourceCategories.push("partner");
      bindings.push({ token: "partner", boundTo: "source.category:partner" });
    }
  }
  if (/\b(feeds?|commercial)\b/.test(lower) && !/\bpartner/.test(lower)) {
    if (!query.sourceCategories.includes("feed")) {
      query.sourceCategories.push("feed");
      bindings.push({ token: "feeds", boundTo: "source.category:feed" });
    }
  }

  const tokens = stripConsumedPhrases(
    stripIndicatorVocabularyPhrases(lower, query.threatGroupIds, query.tags)
  )
    .split(/[\s,]+/)
    .filter(Boolean);

  const ipMatch = raw.match(/\b\d{1,3}(\.\d{1,3}){3}\b/);
  const domainMatch = raw.match(/\b[a-z0-9-]+\.[a-z]{2,}\b/i);
  const hashMatch = raw.match(/\b[a-f0-9]{32,}\b/i);
  const trimmedRaw = raw.trim();
  const bareIoc =
    (ipMatch && ipMatch[0] === trimmedRaw) ||
    (hashMatch && hashMatch[0].toLowerCase() === trimmedRaw.toLowerCase()) ||
    (domainMatch && domainMatch[0].toLowerCase() === trimmedRaw.toLowerCase());

  if (bareIoc) {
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
  } else {
    // Activities, types, source categories — token-by-token
    for (const t of tokens) {
    if (NL_STOP_WORDS.has(t)) continue;
    const tok = t.replace(/[^a-z0-9_]/g, "");
    if (!tok || NL_STOP_WORDS.has(tok)) continue;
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
    if (tok.length > 2) {
      query.unboundTerms.push(tok);
    }
    }

    if (query.unboundTerms.length > 0) {
      const meaningful = query.unboundTerms.filter((t) => !NL_STOP_WORDS.has(t));
      // Leftover words only become a value substring when nothing structural
      // matched. Once facets are bound (threat_group, activity, type…), residual
      // question words in value: would AND real hits down to zero rows.
      if (meaningful.length > 0 && !hasStructuralFilters(query) && !query.text) {
        const extra = meaningful.join(" ");
        query.text = extra;
        bindings.push({ token: extra, boundTo: `value:${extra}` });
        query.unboundTerms = [];
      } else {
        query.unboundTerms = meaningful;
      }
    }
  }

  if (!query.text && !bareIoc) {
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
  }

  // Live-filter fallback — partial values (e.g. "18", "185.1") filter as substring
  const hasStructural = hasStructuralFilters(query);

  if (!query.text && bindings.length === 0 && !hasStructural && ambiguities.length === 0) {
    const text = query.unboundTerms.length > 0 ? query.unboundTerms.join(" ") : raw;
    query.text = text;
    query.unboundTerms = [];
    bindings.push({ token: text, boundTo: `value:${text}` });
  }

  // Confidence — high if we bound at least one structural field; low if all tokens were unbound
  const boundCountFinal = bindings.length;
  const totalSignificant = boundCountFinal + query.unboundTerms.length + ambiguities.length;
  const confidence: "high" | "medium" | "low" =
    boundCountFinal === 0
      ? "low"
      : boundCountFinal / Math.max(1, totalSignificant) >= 0.6
      ? "high"
      : "medium";

  return { query, confidence, bindings, ambiguities };
}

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

  if (looksStructured(raw)) {
    return interpretStructured(raw);
  }

  return interpretNaturalLanguage(raw);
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
  if (q.scoreMax !== undefined) parts.push(`score:<=${q.scoreMax}`);
  for (const st of q.states) parts.push(`state:${st}`);
  if (q.observedWithinDays !== undefined) {
    parts.push(`observed:[now-${q.observedWithinDays}d TO now]`);
  }
  for (const id of q.threatGroupIds) parts.push(`threat_group:${id}`);
  for (const tag of q.tags) parts.push(`tag:${tag}`);
  return parts.join(" AND ");
}

/** True when the query is only a value substring filter (live typing / quick lookup). */
export function isTextOnlyQuery(q: StructuredQuery): boolean {
  return (
    Boolean(q.text) &&
    q.types.length === 0 &&
    q.activities.length === 0 &&
    q.sourceCategories.length === 0 &&
    !q.internalOnly &&
    q.massScanner === undefined &&
    q.scoreMin === undefined &&
    q.scoreMax === undefined &&
    q.states.length === 0 &&
    q.observedWithinDays === undefined &&
    q.threatGroupIds.length === 0 &&
    q.tags.length === 0
  );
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
    if (q.text) {
      const hay =
        `${i.value} ${i.activityClass} ${i.tags.join(" ")} ${i.description ?? ""}`.toLowerCase();
      if (!hay.includes(q.text.toLowerCase())) return false;
    }
    if (q.types.length > 0 && !q.types.includes(i.type)) return false;
    if (q.activities.length > 0 && !q.activities.includes(i.activityClass)) return false;
    if (q.internalOnly && !i.internalObservation) return false;
    if (q.massScanner !== undefined && i.isMassScanner !== q.massScanner) return false;
    if (q.states.length > 0 && !q.states.includes(i.state)) return false;
    if (q.scoreMin !== undefined) {
      const ev = evidenceByIndicator.get(i.id) ?? [];
      const verdict = computeIndicatorVerdict(i, ev, sources);
      if (verdict.score < q.scoreMin) return false;
    }
    if (q.scoreMax !== undefined) {
      const ev = evidenceByIndicator.get(i.id) ?? [];
      const verdict = computeIndicatorVerdict(i, ev, sources);
      if (verdict.score > q.scoreMax) return false;
    }
    if (q.observedWithinDays !== undefined) {
      const cutoff = Date.now() - q.observedWithinDays * 24 * 3600 * 1000;
      if (new Date(i.createdAt).getTime() < cutoff) return false;
    }
    if (q.sourceCategories.length > 0) {
      const ev = evidenceByIndicator.get(i.id) ?? [];
      const cats = new Set(ev.map((e) => sources[e.sourceId]?.category).filter(Boolean));
      if (!q.sourceCategories.some((c) => cats.has(c))) return false;
    }
    if (q.threatGroupIds.length > 0) {
      if (!q.threatGroupIds.some((id) => i.threatGroupIds.includes(id))) return false;
    }
    if (q.tags.length > 0) {
      const tagHay = i.tags.map((t) => t.toLowerCase());
      if (!q.tags.some((t) => tagHay.includes(t.toLowerCase()))) return false;
    }
    return true;
  });
}
