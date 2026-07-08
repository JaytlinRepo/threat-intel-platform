/**
 * Bounded synthesis for agent research replies — hybrid deterministic + Azure.
 */

import { runHybridTask } from "./run-hybrid-task";
import {
  AGENT_SYNTHESIZE_SYSTEM_PROMPT,
  buildAgentSynthesizeUserPrompt,
} from "./prompts/agent-synthesize";
import type { AgentResearchBundle } from "@/lib/agent/research-tools/types";

function formatClaimsDeterministic(bundle: AgentResearchBundle): string {
  if (bundle.claims.length === 0) {
    return "I couldn't load structured reference data for this question — check the links below.";
  }

  const bullets = bundle.claims.map((claim) => `• ${claim.fact}`).join("\n");
  return [
    bullets,
    "_From platform reference data and public reporting — verify against primary sources before acting._",
  ].join("\n\n");
}

export function formatResearchClaimsDeterministic(bundle: AgentResearchBundle): string {
  return formatClaimsDeterministic(bundle);
}

export async function synthesizeAgentResearchReply(input: {
  question: string;
  bundle: AgentResearchBundle;
  signal?: AbortSignal;
}): Promise<{ prose: string; source: "azure" | "deterministic" }> {
  const claimsJson = JSON.stringify(
    input.bundle.claims.map((claim) => ({
      id: claim.id,
      source: claim.source,
      fact: claim.fact.replace(/\*\*/g, ""),
    })),
    null,
    2
  );

  const result = await runHybridTask({
    task: "agent.synthesize",
    buildDeterministic: () => formatClaimsDeterministic(input.bundle),
    buildAzureRequest: () => ({
      messages: [
        { role: "system", content: AGENT_SYNTHESIZE_SYSTEM_PROMPT },
        {
          role: "user",
          content: buildAgentSynthesizeUserPrompt({
            question: input.question,
            claimsJson,
          }),
        },
      ],
    }),
    parseAzure: (content) => {
      const trimmed = content.trim();
      if (!trimmed) return null;
      return trimmed;
    },
    signal: input.signal,
  });

  return { prose: result.value, source: result.source };
}
