import type { AiTask } from "@/lib/ai/types";

/** Specialist identifier within an orchestrated run. */
export type SubAgentId = "brief.synthesis" | "brief.steps" | "brief.thinking";

export type SubAgentWorker<TInput, TOutput> = {
  id: SubAgentId;
  /** Gateway task profile used when this specialist calls Azure. */
  task: AiTask;
  description: string;
  run: (input: TInput, signal?: AbortSignal) => Promise<TOutput | null>;
};

export type SubAgentRunResult<TOutput> = {
  id: SubAgentId;
  task: AiTask;
  output: TOutput | null;
  source: "azure" | "skipped";
  latencyMs: number;
  error?: string;
};

export type SubAgentOrchestratorResult<TMap extends Record<SubAgentId, unknown>> = {
  workers: { [K in SubAgentId]: SubAgentRunResult<TMap[K]> };
};
