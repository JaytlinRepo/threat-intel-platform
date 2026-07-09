"use server";

import type { ChatMessage } from "@/lib/server/azure-openai";
import { completeForTask, isTaskModelAvailable } from "@/lib/ai/model-gateway";

/**
 * Server-side tool planner for the agent loop. The deliver orchestration runs
 * client-side, so LLM planning must hop to the server (where Azure/Sonnet env
 * lives) via this action. Returns null when the model isn't configured or the
 * call fails, which makes the loop fall back to the deterministic planner.
 */
export async function agentPlanToolsAction(
  messages: ChatMessage[]
): Promise<string | null> {
  if (!isTaskModelAvailable("agent.plan_tools")) return null;
  try {
    const { content } = await completeForTask({
      task: "agent.plan_tools",
      messages,
      jsonObject: true,
    });
    return content;
  } catch {
    return null;
  }
}
