// Indicator intel brief via Azure OpenAI — synthesizes tool context into one analyst brief.

import { BRIEF_SYNTHESIZE_SYSTEM_PROMPT } from "@/lib/ai/prompts/brief-synthesize";
import { completeForTask } from "@/lib/ai/model-gateway";
import type { IndicatorAgentBrief, IndicatorBriefToolContext } from "./indicator-brief-types";
import { toolContextForLlm } from "./indicator-brief-types";
import type { ExternalSourceLink } from "./vendor-intel-snapshot";
import { isBriefGenerationAborted } from "./indicator-brief-abort";
import { isAzureOpenAiConfigured } from "./server/azure-openai";
import { checkBriefGrounding } from "./indicator-brief-grounding";

interface LlmBriefPayload {
  headline?: unknown;
  summary?: unknown;
  bullets?: unknown;
}

// Observability for the grounding gate. A silent fallback to the deterministic
// brief hides how often the model inflates — so the layer's trustworthiness would
// be invisible right when someone (an OEM, an auditor) asks for it. Keep a
// process-local running tally so every rejection logs the rate, not just the
// event. Coarse by design (no metrics backend); the ratio is the point.
let groundingChecksTotal = 0;
let groundingRejections = 0;

/** Current grounding rejection rate (rejections / checks) for this process. */
export function briefGroundingRejectionRate(): {
  checks: number;
  rejections: number;
  rate: number;
} {
  return {
    checks: groundingChecksTotal,
    rejections: groundingRejections,
    rate: groundingChecksTotal === 0 ? 0 : groundingRejections / groundingChecksTotal,
  };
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
    const brief = parseAgentBriefPayload(parsed, ctx.sourceLinks);
    if (!brief) return null;

    // Inflation is a bug class, not a copy nit: reject a summary that asserts a
    // detection/corroboration claim the bullets don't carry, or a malicious count
    // above VirusTotal's real figure. Caller falls back to the deterministic
    // (never-inflating) brief.
    const grounding = checkBriefGrounding(brief, ctx);
    groundingChecksTotal += 1;
    if (!grounding.grounded) {
      groundingRejections += 1;
      const pct = ((groundingRejections / groundingChecksTotal) * 100).toFixed(1);
      console.warn(
        `[indicator-brief-llm] rejected ungrounded synthesis ` +
          `(${groundingRejections}/${groundingChecksTotal}, ${pct}% rejected): ` +
          grounding.violations.join("; ")
      );
      return null;
    }
    return brief;
  } catch (error) {
    if (isBriefGenerationAborted(error)) throw error;
    console.error("[indicator-brief-llm] Azure synthesis failed:", error);
    return null;
  }
}
