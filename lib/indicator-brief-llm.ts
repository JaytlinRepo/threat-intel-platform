// Indicator intel brief via Azure OpenAI — synthesizes tool context into one analyst brief.

import type { IndicatorAgentBrief, IndicatorBriefToolContext } from "./indicator-brief-types";
import type { ExternalSourceLink } from "./vendor-intel-snapshot";
import { isBriefGenerationAborted } from "./indicator-brief-abort";
import { azureChatCompletion, isAzureOpenAiConfigured } from "./server/azure-openai";

const SYSTEM_PROMPT = `You are an analyst-facing intelligence agent for a threat-intelligence platform.

You receive structured facts from platform scoring, vendorEnrichmentFacts (per-vendor summaries with optional sourceHref), and agentTools:
- agentTools.enrichment — MCP-style vendor tool plan: which tools were available, which were invoked, and their results (see invoked[].summary)
- agentTools.mitre — ATT&CK technique lookups
- agentTools.documents — analyst notes and sandbox/YARA evidence already on file
Synthesize ONE brief for the analyst.

Rules:
- Use ONLY facts present in the tool context JSON
- Prefer agentTools.enrichment.invoked summaries and vendorEnrichmentFacts for live vendor pulls — these are the tools that ran for this situation
- agentTools.enrichment.available lists tools not invoked (e.g. infrastructure/premium) — do not claim findings from tools that were not invoked
- When vendorEnrichmentFacts is non-empty, weave OTX pulse counts, ThreatFox/MalwareBazaar associations, and AV engine ratios into bullets — cite concrete numbers
- When agentTools.mitre.techniques is non-empty, weave relevant ATT&CK technique names/tactics into bullets where they add context
- When agentTools.documents has analystDescription or evidenceNotes, use those for file/sandbox/analyst narrative — do not invent detonation results
- Do NOT invent IOCs, actors, scores, or vendor findings
- Do NOT contradict the platform recommendation action
- Write for a SOC analyst: clear, concise, decision-oriented
- Merge duplicate facts (e.g. country/hosting mentioned by multiple tools) into single bullets
- headline: one line assessment (max 120 chars)
- summary: 2-3 sentences tying together risk, org relevance, and recommended action
- bullets: 4-8 distinct supporting facts weaving platform evidence and vendor findings (no repetition with summary)
- Include concrete vendor scores and confidence when present in externalToolFacts (e.g. VT engine ratio, AbuseIPDB %)
- Write bullets as one analyst voice — do not label sections or prefix with source names unless needed for clarity
- Do NOT include markdown links in bullets — source links are rendered separately

Return ONLY valid JSON:
{
  "headline": string,
  "summary": string,
  "bullets": string[]
}`;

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
  return JSON.stringify(ctx, null, 2);
}

export async function generateIndicatorBriefWithAzure(
  ctx: IndicatorBriefToolContext,
  signal?: AbortSignal
): Promise<IndicatorAgentBrief | null> {
  if (!isAzureOpenAiConfigured()) return null;

  try {
    const content = await azureChatCompletion(
      [
        { role: "system", content: SYSTEM_PROMPT },
        {
          role: "user",
          content: `Synthesize an indicator brief from this tool context:\n\n${formatToolContext(ctx)}`,
        },
      ],
      { jsonObject: true, temperature: 0.3, maxTokens: 800, signal }
    );

    const parsed = JSON.parse(content) as unknown;
    return parseAgentBriefPayload(parsed, ctx.sourceLinks);
  } catch (error) {
    if (isBriefGenerationAborted(error)) throw error;
    console.error("[indicator-brief-llm] Azure synthesis failed:", error);
    return null;
  }
}
