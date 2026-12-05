// Indicator intel brief via Azure OpenAI — synthesizes tool context into one analyst brief.

import { BRIEF_SYNTHESIZE_SYSTEM_PROMPT } from "@/lib/ai/prompts/brief-synthesize";
import { completeForTask } from "@/lib/ai/model-gateway";
import { formatAgentBriefProse } from "./indicator-brief-prose";
import type { IndicatorAgentBrief, IndicatorBriefToolContext } from "./indicator-brief-types";
import { toolContextForLlm } from "./indicator-brief-types";
import type { ExternalSourceLink } from "./vendor-intel-snapshot";
import { isBriefGenerationAborted } from "./indicator-brief-abort";
import { isAzureOpenAiConfigured, type ChatMessage } from "./server/azure-openai";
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

  return formatAgentBriefProse({
    headline,
    summary,
    bullets,
    sourceLinks: filterSourceLinks(allowedSourceLinks, allowedSourceLinks),
  });
}

function formatToolContext(ctx: IndicatorBriefToolContext): string {
  // Compact (no pretty-print indentation) — the model reads JSON structure
  // fine either way, and indentation whitespace is pure token cost.
  return JSON.stringify(toolContextForLlm(ctx));
}

// Turn the rejected draft + its concrete grounding violations into a corrective
// turn for the retry. A blind re-draw of the same prompt just re-rolls into a
// DIFFERENT hallucination (observed on 103.168.66.101: "101 malicious" on the
// first draft, then "0"/"23" on the second) — the model never learns which claim
// failed. Naming the exact violation, and echoing the draft it belongs to, turns
// the retry into a fix rather than another guess.
function buildGroundingCorrection(draft: string, violations: string[]): ChatMessage[] {
  return [
    { role: "assistant", content: draft },
    {
      role: "user",
      content:
        `That draft was rejected: it asserts detection claims the evidence does not support.\n` +
        violations.map((v) => `- ${v}`).join("\n") +
        `\n\nRewrite the brief so every count is faithful to the evidence. Rules that were ` +
        `violated:\n` +
        `- Every detection number in the headline and summary must appear verbatim in a bullet — ` +
        `do not cite a count at the top that no bullet carries.\n` +
        `- Never report a malicious count above VirusTotal's actual malicious figure. The engine ` +
        `total is the denominator ("N of M engines"), never the malicious count; malicious+suspicious ` +
        `is not the malicious count.\n` +
        `Return ONLY the corrected JSON.`,
    },
  ];
}

export async function generateIndicatorBriefWithAzure(
  ctx: IndicatorBriefToolContext,
  signal?: AbortSignal
): Promise<IndicatorAgentBrief | null> {
  if (!isAzureOpenAiConfigured()) return null;

  // Grounding rejection is stochastic — the model conflates an engine total with a
  // malicious count (e.g. "91 malicious" from "14 malicious of 91 engines") on a
  // minority of runs. Synthesis was single-shot, so one such run dropped the whole
  // agent brief to the terse deterministic fallback — the "agent assessment not
  // showing" symptom on a common VT-scored shape. Retry before falling back, and
  // make the retry CORRECTIVE: feed the rejected draft + its violations back so the
  // model fixes the specific inflation instead of re-rolling into a fresh one (a
  // blind re-draw was observed missing twice on the same IP). The synthesize call
  // is cheap (gpt-4.1-mini, ~4.7k tokens) and only the rejected minority pays for
  // the retry. The grounding contract is unchanged — a rejection still rejects.
  const MAX_ATTEMPTS = 2;
  let correction: ChatMessage[] = [];
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      const { content } = await completeForTask({
        task: "brief.synthesize",
        messages: [
          { role: "system", content: BRIEF_SYNTHESIZE_SYSTEM_PROMPT },
          {
            role: "user",
            content: `Synthesize an indicator brief from this tool context:\n\n${formatToolContext(ctx)}`,
          },
          ...correction,
        ],
        signal,
      });

      const parsed = JSON.parse(content) as unknown;
      const brief = parseAgentBriefPayload(parsed, ctx.sourceLinks);
      if (!brief) {
        if (attempt < MAX_ATTEMPTS) continue;
        return null;
      }

      // Inflation is a bug class, not a copy nit: reject a summary that asserts a
      // detection/corroboration claim the bullets don't carry, or a malicious count
      // above VirusTotal's real figure. Caller falls back to the deterministic
      // (never-inflating) brief once the retries are exhausted.
      const grounding = checkBriefGrounding(brief, ctx);
      groundingChecksTotal += 1;
      if (!grounding.grounded) {
        groundingRejections += 1;
        const pct = ((groundingRejections / groundingChecksTotal) * 100).toFixed(1);
        console.warn(
          `[indicator-brief-llm] rejected ungrounded synthesis ` +
            `(attempt ${attempt}/${MAX_ATTEMPTS}; ${groundingRejections}/${groundingChecksTotal}, ` +
            `${pct}% rejected): ` +
            grounding.violations.join("; ")
        );
        if (attempt < MAX_ATTEMPTS) {
          correction = buildGroundingCorrection(content, grounding.violations);
          continue;
        }
        return null;
      }
      return brief;
    } catch (error) {
      if (isBriefGenerationAborted(error)) throw error;
      console.error("[indicator-brief-llm] Azure synthesis failed:", error);
      if (attempt < MAX_ATTEMPTS) continue;
      return null;
    }
  }
  return null;
}
