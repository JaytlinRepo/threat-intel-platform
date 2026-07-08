import { logSubAgentRun } from "@/lib/ai/observability";
import type {
  SubAgentId,
  SubAgentOrchestratorResult,
  SubAgentRunResult,
  SubAgentWorker,
} from "./types";

export async function runSubAgentsParallel<TInput, TOutputs extends Record<SubAgentId, unknown>>(
  orchestrator: string,
  workers: Array<SubAgentWorker<TInput, TOutputs[SubAgentId]>>,
  input: TInput,
  signal?: AbortSignal
): Promise<SubAgentOrchestratorResult<TOutputs>> {
  const results = await Promise.all(
    workers.map(async (worker) => {
      const started = Date.now();
      if (signal?.aborted) {
        const skipped: SubAgentRunResult<TOutputs[SubAgentId]> = {
          id: worker.id,
          task: worker.task,
          output: null,
          source: "skipped",
          latencyMs: 0,
          error: "aborted",
        };
        logSubAgentRun({
          orchestrator,
          agentId: worker.id,
          task: worker.task,
          latencyMs: 0,
          ok: false,
          source: "skipped",
          error: "aborted",
        });
        return skipped;
      }

      try {
        const output = await worker.run(input, signal);
        const result: SubAgentRunResult<TOutputs[SubAgentId]> = {
          id: worker.id,
          task: worker.task,
          output,
          source: output === null ? "skipped" : "azure",
          latencyMs: Date.now() - started,
        };
        logSubAgentRun({
          orchestrator,
          agentId: worker.id,
          task: worker.task,
          latencyMs: result.latencyMs,
          ok: output !== null,
          source: result.source,
        });
        return result;
      } catch (error) {
        const message = error instanceof Error ? error.message : "worker_error";
        logSubAgentRun({
          orchestrator,
          agentId: worker.id,
          task: worker.task,
          latencyMs: Date.now() - started,
          ok: false,
          source: "skipped",
          error: message,
        });
        throw error;
      }
    })
  );

  const workersMap = {} as SubAgentOrchestratorResult<TOutputs>["workers"];
  for (const result of results) {
    workersMap[result.id] = result as SubAgentRunResult<TOutputs[typeof result.id]>;
  }

  return { workers: workersMap };
}
