// Parallel LLM task — refine deterministic suggested steps (same facts, clearer prose).

import type { IndicatorBriefToolContext } from "./indicator-brief-types";
import type { IndicatorSuggestedStep } from "./indicator-suggested-actions";
import { isBriefGenerationAborted } from "./indicator-brief-abort";
import { azureChatCompletion, isAzureOpenAiConfigured } from "./server/azure-openai";

const SYSTEM_PROMPT = `You refine analyst next-step recommendations for a threat-intelligence platform.

You receive structured tool context and a draft list of suggested steps (already factually correct).

The tool context includes agentTools.mitre (ATT&CK techniques) and agentTools.documents (analyst notes, sandbox/YARA evidence).

Rules:
- Use ONLY facts from the tool context and draft steps — do NOT invent IOCs, assets, cases, or scores
- Do NOT change the platform recommendation action (block/monitor/allow)
- Improve clarity and actionability — short imperative titles, one-line details when helpful
- Preserve step kind (enforce, govern, investigate, validate, correlate)
- Return 2-5 steps max, ordered by urgency

Return ONLY valid JSON:
{
  "steps": [
    { "id": string, "kind": "enforce"|"govern"|"investigate"|"validate"|"correlate", "title": string, "detail": string }
  ]
}`;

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
    const content = await azureChatCompletion(
      [
        { role: "system", content: SYSTEM_PROMPT },
        {
          role: "user",
          content: `Refine these suggested steps:\n\nContext:\n${JSON.stringify(ctx, null, 2)}\n\nDraft:\n${JSON.stringify(draft, null, 2)}`,
        },
      ],
      { jsonObject: true, temperature: 0.2, maxTokens: 500, signal }
    );
    const parsed = JSON.parse(content) as unknown;
    return parseSuggestedStepsPayload(parsed, draft);
  } catch (error) {
    if (isBriefGenerationAborted(error)) throw error;
    return null;
  }
}
