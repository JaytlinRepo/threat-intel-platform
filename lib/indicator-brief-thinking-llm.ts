// Plain-text reasoning trace via Azure — shown in the thinking block while the brief generates.

import type { IndicatorBriefToolContext } from "./indicator-brief-types";
import { isBriefGenerationAborted } from "./indicator-brief-abort";
import { azureChatCompletion, isAzureOpenAiConfigured } from "./server/azure-openai";

const SYSTEM_PROMPT = `You write short internal reasoning for a threat-intelligence analyst.

Given structured context JSON, write 3-5 sentences in first person as one flowing paragraph.

The context includes agentTools:
- mitre: resolved ATT&CK techniques (id, name, tactic) from the indicator and attributed threat groups
- documents: analyst description and evidence notes (sandbox, YARA, analyst assertions, etc.)

Mix two things:
1. What you SEE — concrete facts about the indicator (risk level, outside reports, open cases, org exposure, disagreements between sources)
2. What you're DOING — how you'll turn that into a clear summary and next steps

Rules:
- Plain, non-technical language — no jargon like IOC, enrichment, tool context, or JSON
- Use everyday words: "outside threat feeds", "our network", "open cases", "how risky this looks"
- Use ONLY facts from the context — cite specific scores, sources, and findings when present
- One continuous paragraph — no bullets, numbered steps, or line breaks
- Do not write the final brief — only your observations and reasoning
- Max ~120 words`;

export async function generateThinkingTraceWithAzure(
  ctx: IndicatorBriefToolContext,
  signal?: AbortSignal
): Promise<string | null> {
  if (!isAzureOpenAiConfigured()) return null;

  try {
    const content = await azureChatCompletion(
      [
        { role: "system", content: SYSTEM_PROMPT },
        {
          role: "user",
          content: `Write your reasoning trace for this indicator:\n\n${JSON.stringify(ctx, null, 2)}`,
        },
      ],
      { temperature: 0.35, maxTokens: 280, signal }
    );
    const trimmed = content.trim().replace(/\s+/g, " ");
    return trimmed.length > 0 ? trimmed.slice(0, 1400) : null;
  } catch (error) {
    if (isBriefGenerationAborted(error)) throw error;
    return null;
  }
}
