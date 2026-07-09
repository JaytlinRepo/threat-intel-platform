/**
 * Bounded synthesis for agent research replies — hybrid deterministic + Azure.
 */

import { runHybridTask } from "./run-hybrid-task";
import {
  AGENT_SYNTHESIZE_SYSTEM_PROMPT,
  buildAgentSynthesizeUserPrompt,
} from "./prompts/agent-synthesize";
import type { AgentResearchBundle } from "@/lib/agent/research-tools/types";
import {
  appendResearchPivotOffer,
  buildResearchPivotHintsJson,
} from "@/lib/agent/research-pivot-offer";
import { sanitizeAgentReplyProse } from "@/lib/agent/agent-reply-sanitize";

function formatClaimsDeterministic(
  bundle: AgentResearchBundle,
  question: string
): string {
  if (bundle.claims.length === 0) {
    return "I couldn't load structured reference data for this question — check the links below.";
  }

  const bullets = bundle.claims.map((claim) => `• ${claim.fact}`).join("\n");
  const body = [
    bullets,
    "_From platform reference data and public reporting — verify against primary sources before acting._",
  ].join("\n\n");

  return body;
}

export function formatResearchClaimsDeterministic(
  bundle: AgentResearchBundle,
  question = ""
): string {
  return formatClaimsDeterministic(bundle, question);
}

export async function synthesizeAgentResearchReply(input: {
  question: string;
  bundle: AgentResearchBundle;
  excludeIoc?: string;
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
  const pivotHintsJson = buildResearchPivotHintsJson({
    claims: input.bundle.claims,
    question: input.question,
    excludeIoc: input.excludeIoc,
  });

  const result = await runHybridTask({
    task: "agent.synthesize",
    buildDeterministic: () => formatClaimsDeterministic(input.bundle, input.question),
    buildAzureRequest: () => ({
      messages: [
        { role: "system", content: AGENT_SYNTHESIZE_SYSTEM_PROMPT },
        {
          role: "user",
          content: buildAgentSynthesizeUserPrompt({
            question: input.question,
            claimsJson,
            pivotHintsJson,
          }),
        },
      ],
    }),
    parseAzure: (content) => {
      const trimmed = content.trim();
      return trimmed.length > 0 ? trimmed : null;
    },
    signal: input.signal,
  });

  const prose = sanitizeAgentReplyProse(
    appendResearchPivotOffer(result.value, {
      claims: input.bundle.claims,
      question: input.question,
      excludeIoc: input.excludeIoc,
    })
  );

  return { prose, source: result.source };
}
