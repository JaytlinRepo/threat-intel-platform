/**
 * Bill Lookup agent LLM calls against the per-plan agentTokens budget.
 * Server-only — never import this from client components.
 */

import { getSessionAuth } from "@/lib/auth/resolve-tenant";
import { getIdeTenantContext, recordUsageEvent } from "./usage";
import { isAgentAiTask } from "./agent-task";

export { isAgentAiTask };

export async function recordAgentTokenUsage(input: {
  totalTokens: number;
  inputTokens?: number;
  outputTokens?: number;
  modelId?: string;
  task?: string;
}): Promise<void> {
  const tokens = Math.max(0, Math.floor(input.totalTokens));
  if (tokens <= 0) return;
  if (input.task && !isAgentAiTask(input.task)) return;

  try {
    const session = await getSessionAuth();
    if (!session?.userId) return;
    const ctx = await getIdeTenantContext(session.userId);
    if (!ctx || ctx.productKind !== "analyst_ide") return;

    await recordUsageEvent({
      tenantId: ctx.tenantId,
      userId: session.userId,
      kind: "agent_message",
      quantity: tokens,
      metadata: {
        inputTokens: input.inputTokens ?? null,
        outputTokens: input.outputTokens ?? null,
        modelId: input.modelId ?? null,
        task: input.task ?? null,
      },
    });
  } catch {
    // Billing must not break agent replies — soft-fail.
  }
}
