import { logAiCompletion } from "./observability";
import { MODEL_CATALOG } from "./model-registry";
import { AZURE_DEFAULT_MODEL_ID, AZURE_SONNET_46_MODEL_ID } from "./model-ids";
import { resolveModelChain, TASK_PROFILES } from "./task-profiles";
import type { AiTask, CompletionRequest, CompletionResult } from "./types";
import {
  AzureOpenAiRateLimitError,
  azureChatCompletion,
  isAzureOpenAiConfigured,
  isAzureSonnetConfigured,
  readAzureOpenAiConfig,
  readAzureSonnetDeployment,
  type ChatMessage,
} from "@/lib/server/azure-openai";
import { isAgentAiTask } from "@/lib/ide/agent-task";

async function billAgentTokensIfNeeded(
  task: string,
  result: CompletionResult
): Promise<void> {
  if (!isAgentAiTask(task) || !result.usage) return;
  // Dynamic import keeps Prisma/pg out of any client graph that might pull
  // the gateway transitively (agent deliver path).
  const { recordAgentTokenUsage } = await import("@/lib/ide/agent-token-billing");
  await recordAgentTokenUsage({
    totalTokens: result.usage.totalTokens,
    inputTokens: result.usage.inputTokens,
    outputTokens: result.usage.outputTokens,
    modelId: result.modelId,
    task,
  });
}

async function completeWithAzureDeployment(
  task: AiTask,
  modelId: string,
  deployment: string | undefined,
  messages: ChatMessage[],
  opts: {
    maxTokens: number;
    temperature: number;
    jsonObject?: boolean;
    signal?: AbortSignal;
  }
): Promise<CompletionResult | null> {
  const started = Date.now();
  if (!isAzureOpenAiConfigured()) {
    logAiCompletion({
      task,
      modelId,
      provider: "none",
      latencyMs: Date.now() - started,
      ok: false,
      error: "azure_not_configured",
    });
    return null;
  }

  if (modelId === AZURE_SONNET_46_MODEL_ID && !isAzureSonnetConfigured()) {
    logAiCompletion({
      task,
      modelId,
      provider: "none",
      latencyMs: Date.now() - started,
      ok: false,
      error: "azure_sonnet_not_configured",
    });
    return null;
  }

  try {
    const completion = await azureChatCompletion(messages, {
      maxTokens: opts.maxTokens,
      temperature: opts.temperature,
      jsonObject: opts.jsonObject,
      signal: opts.signal,
      deployment,
    });
    const resolvedDeployment =
      deployment ?? readAzureOpenAiConfig()?.deployment ?? "azure";
    const result: CompletionResult = {
      content: completion.content,
      modelId: `azure:${resolvedDeployment}`,
      provider: "azure",
      usage: completion.usage,
    };
    logAiCompletion({
      task,
      modelId: result.modelId,
      provider: "azure",
      latencyMs: Date.now() - started,
      ok: true,
      inputTokens: result.usage?.inputTokens,
      outputTokens: result.usage?.outputTokens,
      totalTokens: result.usage?.totalTokens,
      cachedInputTokens: result.usage?.cachedInputTokens,
    });
    return result;
  } catch (error) {
    logAiCompletion({
      task,
      modelId,
      provider: "azure",
      latencyMs: Date.now() - started,
      ok: false,
      error: error instanceof Error ? error.message : "azure_error",
    });
    throw error;
  }
}

async function completeWithModel(
  task: AiTask,
  modelId: string,
  messages: ChatMessage[],
  opts: {
    maxTokens: number;
    temperature: number;
    jsonObject?: boolean;
    signal?: AbortSignal;
  }
): Promise<CompletionResult | null> {
  if (modelId === AZURE_DEFAULT_MODEL_ID) {
    return completeWithAzureDeployment(task, modelId, undefined, messages, opts);
  }
  if (modelId === AZURE_SONNET_46_MODEL_ID) {
    return completeWithAzureDeployment(
      task,
      modelId,
      readAzureSonnetDeployment() ?? undefined,
      messages,
      opts
    );
  }

  const started = Date.now();
  logAiCompletion({
    task,
    modelId,
    provider: "none",
    latencyMs: Date.now() - started,
    ok: false,
    error: "unknown_model",
  });
  return null;
}

function isModelIdAvailable(modelId: string): boolean {
  if (modelId === AZURE_DEFAULT_MODEL_ID) return isAzureOpenAiConfigured();
  if (modelId === AZURE_SONNET_46_MODEL_ID) return isAzureSonnetConfigured();
  return false;
}

/** Route a bounded task through the configured model chain (Cursor-style Auto). */
export async function completeForTask(
  request: CompletionRequest
): Promise<CompletionResult> {
  const profile = TASK_PROFILES[request.task];
  const chain = resolveModelChain(request.task, request.modelId ?? "auto");
  const maxTokens = request.maxTokens ?? profile.maxTokens;
  const temperature = request.temperature ?? profile.temperature;
  const jsonObject = request.jsonObject ?? profile.jsonObject;

  let lastError: unknown;
  for (const modelId of chain) {
    try {
      const result = await completeWithModel(request.task, modelId, request.messages, {
        maxTokens,
        temperature,
        jsonObject,
        signal: request.signal,
      });
      if (result) {
        await billAgentTokensIfNeeded(request.task, result);
        return result;
      }
    } catch (error) {
      lastError = error;
      // A 429 means the model is fine but rate-limited — falling back to a
      // different (often weaker) model isn't a substitute for honoring the
      // vendor's backoff window, so surface it instead of degrading quality.
      if (error instanceof AzureOpenAiRateLimitError) break;
    }
  }

  if (lastError instanceof Error) throw lastError;
  throw new Error(`No model available for task ${request.task}`);
}

export function isTaskModelAvailable(task: AiTask, selectedModelId = "auto"): boolean {
  const chain = resolveModelChain(task, selectedModelId);
  return chain.some((modelId) => isModelIdAvailable(modelId));
}

export function availableModelCatalog() {
  if (!isAzureOpenAiConfigured()) {
    return MODEL_CATALOG.filter((entry) => !entry.requiresAzure);
  }
  if (!isAzureSonnetConfigured()) {
    return MODEL_CATALOG.filter((entry) => !entry.requiresAzureSonnet);
  }
  return MODEL_CATALOG;
}
