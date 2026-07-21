"use server";

import { assertUsageAllowed, recordUsageEvent } from "./usage";
import { requireIdeSession } from "./actions-session";

export async function ideBeginAgentMessageAction(): Promise<void> {
  const { session } = await requireIdeSession();
  // Charge one shared Usage unit for this agent turn before any LLM work.
  const { tenantId } = await assertUsageAllowed(session.userId, "agent_message", 1);
  await recordUsageEvent({
    tenantId,
    userId: session.userId,
    kind: "agent_message",
    quantity: 1,
    metadata: { phase: "begin" },
  });
}
