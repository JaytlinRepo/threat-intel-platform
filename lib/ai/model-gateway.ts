import { MODEL_CATALOG } from "./model-registry";
import { resolveModelChain, TASK_PROFILES } from "./task-profiles";
import type { AiTask, CompletionRequest, CompletionResult } from "./types";
import {
  azureChatCompletion,
  isAzureOpenAiConfigured,
  readAzureOpenAiConfig,
  type ChatMessage,
} from "@/lib/server/azure-openai";

async function completeWithModel(
  modelId: string,
  messages: ChatMessage[],
  opts: {
    maxTokens: number;
    temperature: number;
    jsonObject?: boolean;
    signal?: AbortSignal;
  }
): Promise<CompletionResult | null> {
  if (modelId === "azure:default") {
    if (!isAzureOpenAiConfigured()) return null;
    const content = await azureChatCompletion(messages, {
      maxTokens: opts.maxTokens,
      temperature: opts.temperature,
      jsonObject: opts.jsonObject,
      signal: opts.signal,
    });
    const deployment = readAzureOpenAiConfig()?.deployment ?? "azure";
    return { content, modelId: `azure:${deployment}`, provider: "azure" };
  }
  return null;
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
      const result = await completeWithModel(modelId, request.messages, {
        maxTokens,
        temperature,
        jsonObject,
        signal: request.signal,
      });
      if (result) return result;
    } catch (error) {
      lastError = error;
    }
  }

  if (lastError instanceof Error) throw lastError;
  throw new Error(`No model available for task ${request.task}`);
}

export function isTaskModelAvailable(task: AiTask, selectedModelId = "auto"): boolean {
  const chain = resolveModelChain(task, selectedModelId);
  return chain.some((id) => id === "azure:default" && isAzureOpenAiConfigured());
}

export function availableModelCatalog() {
  if (isAzureOpenAiConfigured()) return MODEL_CATALOG;
  return MODEL_CATALOG.filter((m) => !m.requiresAzure);
}
