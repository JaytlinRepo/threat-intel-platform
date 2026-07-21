// Plain-text reasoning trace via Azure — shown in the thinking block while the brief generates.

import { BRIEF_THINKING_SYSTEM_PROMPT } from "@/lib/ai/prompts/brief-thinking";
import { completeForTask } from "@/lib/ai/model-gateway";
import type { IndicatorBriefToolContext } from "./indicator-brief-types";
import { toolContextForLlm } from "./indicator-brief-types";
import { isBriefGenerationAborted } from "./indicator-brief-abort";
import { isAzureOpenAiConfigured } from "./server/azure-openai";

export async function generateThinkingTraceWithAzure(
  ctx: IndicatorBriefToolContext,
  signal?: AbortSignal
): Promise<string | null> {
  if (!isAzureOpenAiConfigured()) return null;

  try {
    const { content } = await completeForTask({
      task: "brief.thinking",
      messages: [
        { role: "system", content: BRIEF_THINKING_SYSTEM_PROMPT },
        {
          role: "user",
          content: `Write your reasoning trace for this indicator:\n\n${JSON.stringify(toolContextForLlm(ctx))}`,
        },
      ],
      signal,
    });
    const trimmed = content.trim().replace(/\s+/g, " ");
    return trimmed.length > 0 ? trimmed.slice(0, 1400) : null;
  } catch (error) {
    if (isBriefGenerationAborted(error)) throw error;
    return null;
  }
}
