import { createAgentThread } from "@/lib/agent/storage";
import type { AgentThread } from "@/lib/agent/types";

export function newMessageId(): string {
  return `msg_${Math.random().toString(36).slice(2, 10)}`;
}

export function initialThreadState(): { threads: AgentThread[]; activeThreadId: string } {
  const thread = createAgentThread();
  return { threads: [thread], activeThreadId: thread.id };
}
