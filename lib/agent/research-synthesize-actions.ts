"use server";

import { synthesizeAgentResearchReply } from "@/lib/ai/agent-synthesize";
import type { AgentResearchBundle } from "@/lib/agent/research-tools/types";

export async function agentSynthesizeResearchAction(input: {
  question: string;
  bundle: AgentResearchBundle;
}): Promise<{
  prose: string;
  source: "azure" | "deterministic";
}> {
  return synthesizeAgentResearchReply({
    question: input.question,
    bundle: input.bundle,
  });
}
