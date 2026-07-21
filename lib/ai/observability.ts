import type { AiTask } from "./types";
import type { SubAgentId } from "./sub-agents/types";

export type AiCompletionLog = {
  task: AiTask;
  modelId: string;
  provider: "azure" | "none";
  latencyMs: number;
  ok: boolean;
  error?: string;
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  /** Provider prompt-cache hits (`cached_tokens`). */
  cachedInputTokens?: number;
};

export type SubAgentRunLog = {
  orchestrator: string;
  agentId: SubAgentId;
  task: AiTask;
  latencyMs: number;
  ok: boolean;
  source: "azure" | "skipped";
  error?: string;
};

/** Structured gateway telemetry — extend to mirror audit / Log Analytics in production. */
export function logAiCompletion(entry: AiCompletionLog): void {
  if (process.env.NODE_ENV === "test") return;
  const payload = {
    event: "ai.completion",
    ...entry,
  };
  if (entry.ok) {
    console.info(JSON.stringify(payload));
  } else {
    console.warn(JSON.stringify(payload));
  }
}

export function logSubAgentRun(entry: SubAgentRunLog): void {
  if (process.env.NODE_ENV === "test") return;
  const payload = {
    event: "ai.sub_agent",
    ...entry,
  };
  if (entry.ok) {
    console.info(JSON.stringify(payload));
  } else {
    console.warn(JSON.stringify(payload));
  }
}
