// Azure OpenAI — server-only LLM calls for bounded tasks (§12.5).
// Supports Microsoft Foundry v1 Responses API and classic chat/completions.

export interface AzureOpenAiConfig {
  endpoint: string;
  apiKey: string;
  deployment: string;
  apiVersion: string;
  usesResponsesApi: boolean;
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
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
  if (direct) return direct;

  for (const item of data.output ?? []) {
    if (item.type !== "message") continue;
    for (const part of item.content ?? []) {
      if (part.type === "output_text" && part.text?.trim()) {
        return part.text.trim();
      }
    }
  }
  return null;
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
): Promise<string> {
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
      input: messages.map((m) => ({ role: m.role, content: m.content })),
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
  };
  const content = extractResponsesText(data);
  if (!content) throw new Error("Azure OpenAI returned an empty response");
  return content;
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
): Promise<string> {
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
      messages,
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
  };
  const content = data.choices?.[0]?.message?.content?.trim();
  if (!content) throw new Error("Azure OpenAI returned an empty response");
  return content;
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
): Promise<string> {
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
