// NL → structured query via Azure OpenAI (§12.5). Server-only.

import { completeForTask } from "@/lib/ai/model-gateway";
import type { ActivityClass, IndicatorType, SourceCategory } from "./types";
import {
  EMPTY_QUERY,
  type InterpretationResult,
  type StructuredQuery,
} from "./search-query";
import { isAzureOpenAiConfigured } from "./server/azure-openai";

const INDICATOR_TYPES: IndicatorType[] = [
  "ip",
  "domain",
  "url",
  "hash_sha256",
  "hash_md5",
  "email",
];

const ACTIVITIES: ActivityClass[] = [
  "c2",
  "scanning",
  "phishing_infrastructure",
  "exploit_kit",
  "credential_harvesting",
  "malware_distribution",
  "lateral_movement",
  "exfiltration",
  "ddos",
  "unknown",
];

const SOURCE_CATEGORIES: SourceCategory[] = [
  "feed",
  "internal",
  "open_source",
  "partner",
  "human",
  "vendor",
];

const SYSTEM_PROMPT = `You translate analyst natural-language search requests into a JSON filter object for a threat-intel workbench.

Return ONLY valid JSON with these optional fields (omit fields that do not apply):
- text: string — substring match on indicator value/tags (actor names, IOC fragments). Do NOT put conversational filler (want, show, all, indicators) or filter phrases (last week, high severity) in text.
- types: array of ${INDICATOR_TYPES.join(" | ")}
- activities: array of ${ACTIVITIES.join(" | ")}
- sourceCategories: array of ${SOURCE_CATEGORIES.join(" | ")}
- internalOnly: boolean — true when the analyst means observed in their environment/network
- massScanner: boolean — false to exclude mass scanners; true for scanners only
- scoreMin: number — minimum verdict score 0-1000 (e.g. "scores above 900" → 900)
- scoreMax: number — maximum verdict score 0-1000 (e.g. "scores below 400" → 400)
- states: array of "published" | "provisional" | "deprecated"
- observedWithinDays: number — exact days (1 for last 24h, 7 for last week, 30 for last month; use precise N for "last N days")
- threatGroupIds: array of tg_apt29 | tg_volt | tg_ta505 | tg_fin7 — APT29/NOBELIUM, Volt Typhoon, TA505, FIN7
- tags: array of tag slugs — e.g. c2, typosquat, beacon, phishing, volt-typhoon

Never invent fields. Never include analytical conclusions. Map conversational phrasing to filters only.`;

interface LlmSearchPayload {
  text?: unknown;
  types?: unknown;
  activities?: unknown;
  sourceCategories?: unknown;
  internalOnly?: unknown;
  massScanner?: unknown;
  scoreMin?: unknown;
  scoreMax?: unknown;
  states?: unknown;
  observedWithinDays?: unknown;
  threatGroupIds?: unknown;
  tags?: unknown;
}

export function parseLlmSearchPayload(raw: unknown): StructuredQuery | null {
  if (!raw || typeof raw !== "object") return null;
  const p = raw as LlmSearchPayload;
  const query: StructuredQuery = { ...EMPTY_QUERY, unboundTerms: [] };

  if (typeof p.text === "string" && p.text.trim()) {
    query.text = p.text.trim();
  }

  if (Array.isArray(p.types)) {
    query.types = p.types.filter(
      (t): t is IndicatorType => typeof t === "string" && INDICATOR_TYPES.includes(t as IndicatorType)
    );
  }

  if (Array.isArray(p.activities)) {
    query.activities = p.activities.filter(
      (a): a is ActivityClass =>
        typeof a === "string" && ACTIVITIES.includes(a as ActivityClass)
    );
  }

  if (Array.isArray(p.sourceCategories)) {
    query.sourceCategories = p.sourceCategories.filter(
      (s): s is SourceCategory =>
        typeof s === "string" && SOURCE_CATEGORIES.includes(s as SourceCategory)
    );
  }

  if (p.internalOnly === true) query.internalOnly = true;
  if (p.massScanner === true) query.massScanner = true;
  if (p.massScanner === false) query.massScanner = false;

  if (typeof p.scoreMin === "number" && Number.isFinite(p.scoreMin)) {
    query.scoreMin = Math.max(0, Math.min(1000, Math.round(p.scoreMin)));
  }

  if (typeof p.scoreMax === "number" && Number.isFinite(p.scoreMax)) {
    query.scoreMax = Math.max(0, Math.min(1000, Math.round(p.scoreMax)));
  }

  if (Array.isArray(p.states)) {
    query.states = p.states.filter(
      (s): s is import("./types").IndicatorState =>
        s === "published" || s === "provisional" || s === "deprecated"
    );
  }

  if (typeof p.observedWithinDays === "number" && Number.isFinite(p.observedWithinDays)) {
    query.observedWithinDays = Math.max(1, Math.min(365, Math.round(p.observedWithinDays)));
  }

  if (Array.isArray(p.threatGroupIds)) {
    query.threatGroupIds = p.threatGroupIds.filter(
      (id): id is string => typeof id === "string" && id.startsWith("tg_")
    );
  }

  if (Array.isArray(p.tags)) {
    query.tags = p.tags
      .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
      .map((t) => t.toLowerCase());
  }

  const hasFilter =
    Boolean(query.text) ||
    query.types.length > 0 ||
    query.activities.length > 0 ||
    query.sourceCategories.length > 0 ||
    query.internalOnly ||
    query.massScanner !== undefined ||
    query.scoreMin !== undefined ||
    query.scoreMax !== undefined ||
    query.states.length > 0 ||
    query.observedWithinDays !== undefined ||
    query.threatGroupIds.length > 0 ||
    query.tags.length > 0;

  return hasFilter ? query : null;
}

export function interpretationFromStructuredQuery(
  query: StructuredQuery,
  confidence: InterpretationResult["confidence"] = "high"
): InterpretationResult {
  const bindings: InterpretationResult["bindings"] = [];
  if (query.text) bindings.push({ token: query.text, boundTo: `value:${query.text}` });
  for (const t of query.types) bindings.push({ token: t, boundTo: `type:${t}` });
  for (const a of query.activities) bindings.push({ token: a, boundTo: `activity:${a}` });
  for (const s of query.sourceCategories) {
    bindings.push({ token: s, boundTo: `source.category:${s}` });
  }
  if (query.internalOnly) bindings.push({ token: "internal", boundTo: "internal:true" });
  if (query.massScanner === false) {
    bindings.push({ token: "no scanners", boundTo: "mass_scanner:false" });
  }
  if (query.massScanner === true) bindings.push({ token: "scanners", boundTo: "mass_scanner:true" });
  if (query.scoreMin !== undefined) {
    bindings.push({ token: String(query.scoreMin), boundTo: `score:>=${query.scoreMin}` });
  }
  if (query.scoreMax !== undefined) {
    bindings.push({ token: String(query.scoreMax), boundTo: `score:<=${query.scoreMax}` });
  }
  for (const st of query.states) {
    bindings.push({ token: st, boundTo: `state:${st}` });
  }
  if (query.observedWithinDays !== undefined) {
    bindings.push({
      token: `${query.observedWithinDays}d`,
      boundTo: `observed:[now-${query.observedWithinDays}d TO now]`,
    });
  }
  for (const id of query.threatGroupIds) {
    bindings.push({ token: id, boundTo: `threat_group:${id}` });
  }
  for (const tag of query.tags) {
    bindings.push({ token: tag, boundTo: `tag:${tag}` });
  }
  return { query, confidence, bindings, ambiguities: [] };
}

export async function interpretNaturalLanguageWithAzure(
  input: string
): Promise<InterpretationResult | null> {
  if (!isAzureOpenAiConfigured()) return null;

  const trimmed = input.trim();
  if (!trimmed) return null;

  try {
    const { content } = await completeForTask({
      task: "search.interpret",
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: trimmed },
      ],
    });

    const parsed = JSON.parse(content) as unknown;
    const query = parseLlmSearchPayload(parsed);
    if (!query) return null;
    return interpretationFromStructuredQuery(query, "high");
  } catch {
    return null;
  }
}
