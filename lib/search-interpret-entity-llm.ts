// NL → workbench entity list filters via Azure OpenAI. Server-only.

import { completeForTask } from "@/lib/ai/model-gateway";
import type { ClusterKind } from "./clusters";
import { THREAT_GROUP_VOCAB } from "./search-vocabulary";
import type { WorkbenchEntityTab } from "./workbench-tabs";
import { workbenchEntityTabLabel } from "./workbench-tabs";
import type { CaseSeverity, CaseStatus, EventKind } from "./types";
import {
  type EntityInterpretationResult,
  type WorkbenchListQuery,
  hasWorkbenchListFilters,
  inputHasExplicitDayWindow,
  inputHasVocabularyBindings,
  interpretEntityListQuery,
} from "./workbench-list-query";
import { isAzureOpenAiConfigured } from "./server/azure-openai";

const CLUSTER_KINDS: ClusterKind[] = [
  "infrastructure",
  "artifact",
  "emergent",
  "custom",
  "attribution",
  "behavioral",
  "source",
];

const CASE_STATUSES: CaseStatus[] = [
  "open",
  "in_progress",
  "suspended",
  "resolved_true_positive",
  "resolved_false_positive",
  "resolved_benign_true",
  "cold",
];

const CASE_SEVERITIES: CaseSeverity[] = ["routine", "elevated", "critical"];

const EVENT_KINDS: EventKind[] = [
  "indicator.submitted",
  "indicator.promoted",
  "indicator.enriched",
  "case.created",
  "case.state_changed",
  "case.note_added",
  "disposition.received",
  "source.reliability_changed",
  "integration.paused",
  "integration.resumed",
];

interface LlmEntityPayload {
  text?: unknown;
  activeWithinDays?: unknown;
  observedWithinDays?: unknown;
  internalOnly?: unknown;
  threatGroupIds?: unknown;
  tags?: unknown;
  clusterKinds?: unknown;
  caseStatuses?: unknown;
  caseSeverities?: unknown;
  eventKinds?: unknown;
}

function entitySystemPrompt(tab: WorkbenchEntityTab): string {
  const entity = workbenchEntityTabLabel(tab);
  const threatIds = THREAT_GROUP_VOCAB.map((g) => g.id).join(" | ");
  return `You translate analyst natural-language workbench search requests into a JSON filter for ${entity}.

Return ONLY valid JSON with these optional fields (omit fields that do not apply):
- text: string — substring on names, labels, or keywords not covered by other fields. Do NOT put time phrases or actor names here when threatGroupIds applies.
- activeWithinDays: number — exact activity window in days ("6 days ago", "last 6 days" → 6; "last week" → 7; "last month" → 30). Never round explicit day counts.
- internalOnly: boolean — internally observed / internal hits
- threatGroupIds: array of ${threatIds} — when analyst names APT29, NOBELIUM, Volt Typhoon, FIN7, TA505, etc.
- tags: array of strings — indicator tag slugs (e.g. c2, typosquat, beacon, phishing)
- clusterKinds: array of ${CLUSTER_KINDS.join(" | ")} — for indicator groups tab only
- caseStatuses: array of ${CASE_STATUSES.join(" | ")} — for cases tab
- caseSeverities: array of ${CASE_SEVERITIES.join(" | ")} — for cases tab
- eventKinds: array of ${EVENT_KINDS.join(" | ")} — for events tab

Never invent fields. Never include analytical conclusions. Map conversational phrasing to filters only.`;
}

function stringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((v): v is string => typeof v === "string" && v.trim().length > 0);
}

export function parseLlmEntityPayload(raw: unknown): WorkbenchListQuery | null {
  if (!raw || typeof raw !== "object") return null;
  const p = raw as LlmEntityPayload;
  const query: WorkbenchListQuery = { text: "" };

  if (typeof p.text === "string" && p.text.trim()) {
    query.text = p.text.trim().toLowerCase();
  }

  const daysRaw =
    typeof p.activeWithinDays === "number"
      ? p.activeWithinDays
      : typeof p.observedWithinDays === "number"
        ? p.observedWithinDays
        : undefined;

  if (daysRaw !== undefined && Number.isFinite(daysRaw)) {
    query.activeWithinDays = Math.max(1, Math.min(365, Math.round(daysRaw)));
  }

  if (p.internalOnly === true) query.internalOnly = true;

  const threatGroupIds = stringArray(p.threatGroupIds).filter((id) =>
    THREAT_GROUP_VOCAB.some((g) => g.id === id)
  );
  if (threatGroupIds.length > 0) query.threatGroupIds = threatGroupIds;

  const tags = stringArray(p.tags).map((t) => t.toLowerCase());
  if (tags.length > 0) query.tags = tags;

  const clusterKinds = stringArray(p.clusterKinds).filter((k): k is ClusterKind =>
    CLUSTER_KINDS.includes(k as ClusterKind)
  );
  if (clusterKinds.length > 0) query.clusterKinds = clusterKinds;

  const caseStatuses = stringArray(p.caseStatuses).filter((s): s is CaseStatus =>
    CASE_STATUSES.includes(s as CaseStatus)
  );
  if (caseStatuses.length > 0) query.caseStatuses = caseStatuses;

  const caseSeverities = stringArray(p.caseSeverities).filter((s): s is CaseSeverity =>
    CASE_SEVERITIES.includes(s as CaseSeverity)
  );
  if (caseSeverities.length > 0) query.caseSeverities = caseSeverities;

  const eventKinds = stringArray(p.eventKinds).filter((k): k is EventKind =>
    EVENT_KINDS.includes(k as EventKind)
  );
  if (eventKinds.length > 0) query.eventKinds = eventKinds;

  return hasWorkbenchListFilters(query) ? query : null;
}

export function interpretationFromEntityQuery(
  query: WorkbenchListQuery,
  confidence: EntityInterpretationResult["confidence"] = "high"
): EntityInterpretationResult {
  return { query, confidence, ambiguities: [] };
}

export async function interpretEntityListWithAzure(
  input: string,
  tab: WorkbenchEntityTab
): Promise<EntityInterpretationResult | null> {
  if (!isAzureOpenAiConfigured()) return null;

  const trimmed = input.trim();
  if (!trimmed) return null;

  try {
    const { content } = await completeForTask({
      task: "search.interpret.entity",
      messages: [
        { role: "system", content: entitySystemPrompt(tab) },
        { role: "user", content: trimmed },
      ],
    });

    const parsed = JSON.parse(content) as unknown;
    const query = parseLlmEntityPayload(parsed);
    if (!query) return null;
    return interpretationFromEntityQuery(query, "high");
  } catch {
    return null;
  }
}

function unionField<T>(azure: T[] | undefined, deterministic: T[] | undefined): T[] | undefined {
  const merged = [...new Set([...(azure ?? []), ...(deterministic ?? [])])];
  return merged.length > 0 ? merged : undefined;
}

export function mergeEntityAzureResult(
  deterministic: EntityInterpretationResult,
  azure: EntityInterpretationResult,
  input: string
): EntityInterpretationResult {
  const merged: EntityInterpretationResult = {
    ...azure,
    query: {
      ...azure.query,
      threatGroupIds: unionField(azure.query.threatGroupIds, deterministic.query.threatGroupIds),
      tags: unionField(azure.query.tags, deterministic.query.tags),
      clusterKinds: unionField(azure.query.clusterKinds, deterministic.query.clusterKinds),
      caseStatuses: unionField(azure.query.caseStatuses, deterministic.query.caseStatuses),
      caseSeverities: unionField(azure.query.caseSeverities, deterministic.query.caseSeverities),
      eventKinds: unionField(azure.query.eventKinds, deterministic.query.eventKinds),
    },
  };

  if (
    inputHasExplicitDayWindow(input) &&
    deterministic.query.activeWithinDays !== undefined
  ) {
    merged.query.activeWithinDays = deterministic.query.activeWithinDays;
  } else if (
    merged.query.activeWithinDays === undefined &&
    deterministic.query.activeWithinDays !== undefined
  ) {
    merged.query.activeWithinDays = deterministic.query.activeWithinDays;
  }

  if (deterministic.query.internalOnly) {
    merged.query.internalOnly = true;
  }

  if (inputHasVocabularyBindings(input)) {
    merged.query.threatGroupIds = deterministic.query.threatGroupIds?.length
      ? deterministic.query.threatGroupIds
      : merged.query.threatGroupIds;
    merged.query.clusterKinds = deterministic.query.clusterKinds?.length
      ? deterministic.query.clusterKinds
      : merged.query.clusterKinds;
    merged.query.caseStatuses = deterministic.query.caseStatuses?.length
      ? deterministic.query.caseStatuses
      : merged.query.caseStatuses;
    merged.query.caseSeverities = deterministic.query.caseSeverities?.length
      ? deterministic.query.caseSeverities
      : merged.query.caseSeverities;
    merged.query.eventKinds = deterministic.query.eventKinds?.length
      ? deterministic.query.eventKinds
      : merged.query.eventKinds;
  }

  if (!merged.query.text && deterministic.query.text) {
    merged.query.text = deterministic.query.text;
  }

  return merged;
}

export async function interpretEntityListHybrid(
  input: string,
  tab: WorkbenchEntityTab
): Promise<{ result: EntityInterpretationResult; source: "deterministic" | "azure" }> {
  const trimmed = input.trim();
  const deterministic = interpretEntityListQuery(trimmed, tab);

  if (!trimmed || !isAzureOpenAiConfigured()) {
    return { result: deterministic, source: "deterministic" };
  }

  const azure = await interpretEntityListWithAzure(trimmed, tab);
  if (azure) {
    return {
      result: mergeEntityAzureResult(deterministic, azure, trimmed),
      source: "azure",
    };
  }
  return { result: deterministic, source: "deterministic" };
}
