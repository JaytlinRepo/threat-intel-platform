import { completeForTask, isTaskModelAvailable } from "./model-gateway";
import type { AiTask, CompletionRequest } from "./types";
import { isAzureOpenAiConfigured } from "@/lib/server/azure-openai";

export type HybridTaskResult<T> = {
  value: T;
  source: "azure" | "deterministic";
  configured: boolean;
};

export type RunHybridTaskOptions<T> = {
  task: AiTask;
  buildDeterministic: () => T;
  buildAzureRequest: () => Omit<CompletionRequest, "task">;
  parseAzure: (content: string) => T | null;
  signal?: AbortSignal;
};

/**
 * Standard hybrid pattern: deterministic baseline, optional Azure upgrade via gateway.
 */
export async function runHybridTask<T>(
  options: RunHybridTaskOptions<T>
): Promise<HybridTaskResult<T>> {
  const deterministic = options.buildDeterministic();
  const configured = isAzureOpenAiConfigured();

  if (!configured || !isTaskModelAvailable(options.task)) {
    return { value: deterministic, source: "deterministic", configured };
  }

  try {
    const { content } = await completeForTask({
      task: options.task,
      ...options.buildAzureRequest(),
      signal: options.signal,
    });
    const parsed = options.parseAzure(content);
    if (parsed !== null) {
      return { value: parsed, source: "azure", configured: true };
    }
  } catch (error) {
    // A caller-initiated cancellation must propagate — returning the
    // deterministic baseline here would render a stale reply for a turn the
    // caller already abandoned. An internal timeout (the gateway's own
    // AbortSignal.timeout, which does not flip options.signal) still degrades.
    if (options.signal?.aborted) throw error;
    // otherwise fall through to deterministic
  }

  return { value: deterministic, source: "deterministic", configured: true };
}
