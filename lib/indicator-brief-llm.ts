// Indicator intel brief via Azure OpenAI — synthesizes tool context into one analyst brief.

import { BRIEF_SYNTHESIZE_SYSTEM_PROMPT } from "@/lib/ai/prompts/brief-synthesize";
import { completeForTask } from "@/lib/ai/model-gateway";
import type { IndicatorAgentBrief, IndicatorBriefToolContext } from "./indicator-brief-types";
import { toolContextForLlm } from "./indicator-brief-types";
import type { ExternalSourceLink } from "./vendor-intel-snapshot";
import { isBriefGenerationAborted } from "./indicator-brief-abort";
import { isAzureOpenAiConfigured } from "./server/azure-openai";

interface LlmBriefPayload {
  headline?: unknown;
  summary?: unknown;
  bullets?: unknown;
}

function clampText(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}

function filterSourceLinks(
  allowed: ExternalSourceLink[],
  _requested: ExternalSourceLink[]
): ExternalSourceLink[] {
  return allowed;
}

export function parseAgentBriefPayload(
  raw: unknown,
  allowedSourceLinks: ExternalSourceLink[]
): IndicatorAgentBrief | null {
  if (!raw || typeof raw !== "object") return null;
  const p = raw as LlmBriefPayload;

  const headline = clampText(p.headline, 120);
  const summary = clampText(p.summary, 600);
  if (!headline || !summary) return null;

  const bullets = Array.isArray(p.bullets)
    ? p.bullets
        .filter((b): b is string => typeof b === "string" && b.trim().length > 0)
        .map((b) => b.trim().slice(0, 280))
        .slice(0, 8)
    : [];

  if (bullets.length === 0) return null;

  return {
    headline,
    summary,
    bullets,
    sourceLinks: filterSourceLinks(allowedSourceLinks, allowedSourceLinks),
  };
}

function formatToolContext(ctx: IndicatorBriefToolContext): string {
  // Compact (no pretty-print indentation) — the model reads JSON structure
  // fine either way, and indentation whitespace is pure token cost.
  return JSON.stringify(toolContextForLlm(ctx));
}

export async function generateIndicatorBriefWithAzure(
  ctx: IndicatorBriefToolContext,
  signal?: AbortSignal
): Promise<IndicatorAgentBrief | null> {
  if (!isAzureOpenAiConfigured()) return null;

  try {
    const { content } = await completeForTask({
      task: "brief.synthesize",
      messages: [
        { role: "system", content: BRIEF_SYNTHESIZE_SYSTEM_PROMPT },
        {
          role: "user",
          content: `Synthesize an indicator brief from this tool context:\n\n${formatToolContext(ctx)}`,
        },
      ],
      signal,
    });

    const parsed = JSON.parse(content) as unknown;
    return parseAgentBriefPayload(parsed, ctx.sourceLinks);
  } catch (error) {
    if (isBriefGenerationAborted(error)) throw error;
    console.error("[indicator-brief-llm] Azure synthesis failed:", error);
    return null;
  }
}
