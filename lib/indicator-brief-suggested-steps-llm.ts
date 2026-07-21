// Parallel LLM task — refine deterministic suggested steps (same facts, clearer prose).

import { BRIEF_STEPS_SYSTEM_PROMPT } from "@/lib/ai/prompts/brief-steps";
import { completeForTask } from "@/lib/ai/model-gateway";
import type { IndicatorBriefToolContext } from "./indicator-brief-types";
import { toolContextForLlm } from "./indicator-brief-types";
import type { IndicatorSuggestedStep } from "./indicator-suggested-actions";
import { isBriefGenerationAborted } from "./indicator-brief-abort";
import { isAzureOpenAiConfigured } from "./server/azure-openai";

const ALLOWED_KINDS = new Set([
  "enforce",
  "govern",
  "investigate",
  "validate",
  "correlate",
]);

export function parseSuggestedStepsPayload(
  raw: unknown,
  draft: IndicatorSuggestedStep[]
): IndicatorSuggestedStep[] | null {
  if (!raw || typeof raw !== "object") return null;
  const steps = (raw as { steps?: unknown }).steps;
  if (!Array.isArray(steps) || steps.length === 0) return null;

  const draftIds = new Set(draft.map((s) => s.id));
  const out: IndicatorSuggestedStep[] = [];

  for (const item of steps) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const kind = row.kind;
    const title = typeof row.title === "string" ? row.title.trim().slice(0, 120) : "";
    const id = typeof row.id === "string" ? row.id.trim() : "";
    if (!title || typeof kind !== "string" || !ALLOWED_KINDS.has(kind)) continue;

    const detail =
      typeof row.detail === "string" ? row.detail.trim().slice(0, 200) : undefined;

    out.push({
      id: draftIds.has(id) ? id : `llm-${out.length}`,
      kind: kind as IndicatorSuggestedStep["kind"],
      title,
      detail: detail || undefined,
    });
  }

  return out.length > 0 ? out.slice(0, 5) : null;
}

export async function refineSuggestedStepsWithAzure(
  ctx: IndicatorBriefToolContext,
  draft: IndicatorSuggestedStep[],
  signal?: AbortSignal
): Promise<IndicatorSuggestedStep[] | null> {
  if (!isAzureOpenAiConfigured() || draft.length === 0) return null;

  try {
    const { content } = await completeForTask({
      task: "brief.steps",
      messages: [
        { role: "system", content: BRIEF_STEPS_SYSTEM_PROMPT },
        {
          role: "user",
          content: `Refine these suggested steps:\n\nContext:\n${JSON.stringify(toolContextForLlm(ctx))}\n\nDraft:\n${JSON.stringify(draft)}`,
        },
      ],
      signal,
    });
    const parsed = JSON.parse(content) as unknown;
    return parseSuggestedStepsPayload(parsed, draft);
  } catch (error) {
    if (isBriefGenerationAborted(error)) throw error;
    return null;
  }
}
