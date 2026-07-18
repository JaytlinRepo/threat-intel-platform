// Azure OpenAI — server-only LLM calls for bounded tasks (§12.5).
// Supports Microsoft Foundry v1 Responses API and classic chat/completions.

export interface AzureOpenAiConfig {
  endpoint: string;
  apiKey: string;
  deployment: string;
  apiVersion: string;
  usesResponsesApi: boolean;
}

/** A text or inline-image part of a multimodal message. */
export type ChatContentPart =
  | { type: "text"; text: string }
  | { type: "image"; dataUrl: string };

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  /** String for text-only messages, or parts for multimodal (image) input. */
  content: string | ChatContentPart[];
}

/** Flatten a message's content to plain text (token fallback, logging). */
export function chatMessageText(content: string | ChatContentPart[]): string {
  if (typeof content === "string") return content;
  return content
    .map((part) => (part.type === "text" ? part.text : "[image]"))
    .join("\n");
}

/** Serialize content for the Foundry v1 Responses API (always typed parts). */
function toResponsesContent(
  content: string | ChatContentPart[]
): Array<Record<string, unknown>> {
  if (typeof content === "string") {
    return [{ type: "input_text", text: content }];
  }
  return content.map((part) =>
    part.type === "text"
      ? { type: "input_text", text: part.text }
      : { type: "input_image", image_url: part.dataUrl }
  );
}

/**
 * Foundry `/openai/v1/responses` requires an explicit `type: "message"` on every
 * input item. OpenAI's direct API infers it; Azure rejects a missing type as `''`.
 */
export function toResponsesInputItems(
  messages: ChatMessage[]
): Array<{ type: "message"; role: ChatMessage["role"]; content: Array<Record<string, unknown>> }> {
  return messages.map((message) => ({
    type: "message" as const,
    role: message.role,
    content: toResponsesContent(message.content),
  }));
}

/** Serialize content for the classic Chat Completions API. */
function toClassicContent(
  content: string | ChatContentPart[]
): string | Array<Record<string, unknown>> {
  if (typeof content === "string") return content;
  return content.map((part) =>
    part.type === "text"
      ? { type: "text", text: part.text }
      : { type: "image_url", image_url: { url: part.dataUrl } }
  );
}

export interface LlmTokenUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export interface AzureChatCompletionResult {
  content: string;
  usage: LlmTokenUsage;
}

/** Normalize AZURE_OPENAI_ENDPOINT to a v1 /responses URL. */
export function resolveAzureResponsesUrl(endpoint: string): string {
  const trimmed = endpoint.trim().replace(/\/$/, "");
  if (trimmed.endsWith("/openai/v1/responses")) return trimmed;
  if (trimmed.endsWith("/openai/v1")) return `${trimmed}/responses`;
  if (trimmed.includes("/api/projects/")) {
    return `${trimmed}/openai/v1/responses`;
  }
  return `${trimmed}/openai/v1/responses`;
}

export function usesAzureResponsesApi(endpoint: string): boolean {
  const e = endpoint.trim();
  return e.includes("services.ai.azure.com") || e.includes("/openai/v1");
}

export function isAzureOpenAiConfigured(): boolean {
  return readAzureOpenAiConfig() !== null;
}

export function readAzureOpenAiConfig(): AzureOpenAiConfig | null {
  const endpoint = process.env.AZURE_OPENAI_ENDPOINT?.trim();
  const apiKey = process.env.AZURE_OPENAI_API_KEY?.trim();
  const deployment = process.env.AZURE_OPENAI_DEPLOYMENT?.trim();
  if (!endpoint || !apiKey || !deployment) return null;

  const normalized = endpoint.replace(/\/$/, "");
  const responsesApi = usesAzureResponsesApi(normalized);

  return {
    endpoint: normalized,
    apiKey,
    deployment,
    apiVersion: process.env.AZURE_OPENAI_API_VERSION?.trim() || "2024-10-21",
    usesResponsesApi: responsesApi,
  };
}

/** Claude Sonnet 4.6 (or other) deployment name in the same Foundry resource. */
export function readAzureSonnetDeployment(): string | null {
  const deployment = process.env.AZURE_OPENAI_DEPLOYMENT_SONNET?.trim();
  return deployment || null;
}

export function isAzureSonnetConfigured(): boolean {
  return isAzureOpenAiConfigured() && Boolean(readAzureSonnetDeployment());
}

function extractResponsesText(data: {
  output_text?: string;
  output?: { type?: string; content?: { type?: string; text?: string }[] }[];
}): string | null {
  const direct = data.output_text?.trim();
  if (direct) return unwrapModelText(direct);

  for (const item of data.output ?? []) {
    if (item.type !== "message") continue;
    for (const part of item.content ?? []) {
      if (part.type === "output_text" && part.text?.trim()) {
        return unwrapModelText(part.text);
      }
    }
  }
  return null;
}

/** Claude (and some other models) wrap JSON in ``` fences despite json_object format. */
export function unwrapModelText(content: string): string {
  const trimmed = content.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return fenced ? fenced[1]!.trim() : trimmed;
}

/** Rough fallback when the provider omits usage (~4 chars per token). */
export function estimateTokensFromText(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return Math.max(1, Math.ceil(trimmed.length / 4));
}

export function parseResponsesApiUsage(
  data: {
    usage?: {
      input_tokens?: number;
      output_tokens?: number;
      total_tokens?: number;
    };
  },
  fallbackText: string
): LlmTokenUsage {
  const inputTokens = data.usage?.input_tokens;
  const outputTokens = data.usage?.output_tokens;
  if (
    typeof inputTokens === "number" &&
    typeof outputTokens === "number" &&
    Number.isFinite(inputTokens) &&
    Number.isFinite(outputTokens)
  ) {
    const total =
      typeof data.usage?.total_tokens === "number" && Number.isFinite(data.usage.total_tokens)
        ? data.usage.total_tokens
        : inputTokens + outputTokens;
    return {
      inputTokens: Math.max(0, Math.floor(inputTokens)),
      outputTokens: Math.max(0, Math.floor(outputTokens)),
      totalTokens: Math.max(1, Math.floor(total)),
    };
  }
  const estimated = estimateTokensFromText(fallbackText);
  return { inputTokens: estimated, outputTokens: 0, totalTokens: estimated };
}

export function parseClassicChatUsage(
  data: {
    usage?: {
      prompt_tokens?: number;
      completion_tokens?: number;
      total_tokens?: number;
    };
  },
  fallbackText: string
): LlmTokenUsage {
  const inputTokens = data.usage?.prompt_tokens;
  const outputTokens = data.usage?.completion_tokens;
  if (
    typeof inputTokens === "number" &&
    typeof outputTokens === "number" &&
    Number.isFinite(inputTokens) &&
    Number.isFinite(outputTokens)
  ) {
    const total =
      typeof data.usage?.total_tokens === "number" && Number.isFinite(data.usage.total_tokens)
        ? data.usage.total_tokens
        : inputTokens + outputTokens;
    return {
      inputTokens: Math.max(0, Math.floor(inputTokens)),
      outputTokens: Math.max(0, Math.floor(outputTokens)),
      totalTokens: Math.max(1, Math.floor(total)),
    };
  }
  const estimated = estimateTokensFromText(fallbackText);
  return { inputTokens: estimated, outputTokens: 0, totalTokens: estimated };
}

async function azureResponsesCompletion(
  config: AzureOpenAiConfig,
  messages: ChatMessage[],
  opts?: {
    jsonObject?: boolean;
    temperature?: number;
    maxTokens?: number;
    signal?: AbortSignal;
    deployment?: string;
  }
): Promise<AzureChatCompletionResult> {
  const url = resolveAzureResponsesUrl(config.endpoint);
  const model = opts?.deployment?.trim() || config.deployment;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "api-key": config.apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      input: toResponsesInputItems(messages),
      temperature: opts?.temperature ?? 0,
      max_output_tokens: opts?.maxTokens ?? 600,
      ...(opts?.jsonObject ? { text: { format: { type: "json_object" } } } : {}),
    }),
    signal: opts?.signal,
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Azure OpenAI ${res.status}: ${body.slice(0, 240)}`);
  }

  const data = (await res.json()) as {
    output_text?: string;
    output?: { type?: string; content?: { type?: string; text?: string }[] }[];
    usage?: {
      input_tokens?: number;
      output_tokens?: number;
      total_tokens?: number;
    };
  };
  const content = extractResponsesText(data);
  if (!content) throw new Error("Azure OpenAI returned an empty response");
  const inputFallback = messages.map((m) => chatMessageText(m.content)).join("\n");
  return {
    content,
    usage: parseResponsesApiUsage(data, `${inputFallback}\n${content}`),
  };
}

async function azureClassicChatCompletion(
  config: AzureOpenAiConfig,
  messages: ChatMessage[],
  opts?: {
    jsonObject?: boolean;
    temperature?: number;
    maxTokens?: number;
    signal?: AbortSignal;
    deployment?: string;
  }
): Promise<AzureChatCompletionResult> {
  const base = config.endpoint.replace(/\/openai\/v1.*$/, "");
  const deployment = opts?.deployment?.trim() || config.deployment;
  const url =
    `${base}/openai/deployments/${encodeURIComponent(deployment)}` +
    `/chat/completions?api-version=${encodeURIComponent(config.apiVersion)}`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "api-key": config.apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messages: messages.map((m) => ({ role: m.role, content: toClassicContent(m.content) })),
      temperature: opts?.temperature ?? 0,
      max_tokens: opts?.maxTokens ?? 600,
      ...(opts?.jsonObject ? { response_format: { type: "json_object" } } : {}),
    }),
    signal: opts?.signal,
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Azure OpenAI ${res.status}: ${body.slice(0, 240)}`);
  }

  const data = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
    usage?: {
      prompt_tokens?: number;
      completion_tokens?: number;
      total_tokens?: number;
    };
  };
  const content = data.choices?.[0]?.message?.content?.trim();
  if (!content) throw new Error("Azure OpenAI returned an empty response");
  const inputFallback = messages.map((m) => chatMessageText(m.content)).join("\n");
  return {
    content: unwrapModelText(content),
    usage: parseClassicChatUsage(data, `${inputFallback}\n${content}`),
  };
}

export async function azureChatCompletion(
  messages: ChatMessage[],
  opts?: {
    jsonObject?: boolean;
    temperature?: number;
    maxTokens?: number;
    signal?: AbortSignal;
    /** Override deployment (e.g. AZURE_OPENAI_DEPLOYMENT_SONNET for Claude Sonnet 4.6). */
    deployment?: string;
  }
): Promise<AzureChatCompletionResult> {
  if (opts?.signal?.aborted) {
    throw new DOMException("The operation was aborted.", "AbortError");
  }
  const config = readAzureOpenAiConfig();
  if (!config) {
    throw new Error("Azure OpenAI is not configured");
  }

  if (config.usesResponsesApi) {
    return azureResponsesCompletion(config, messages, opts);
  }
  return azureClassicChatCompletion(config, messages, opts);
}
