import { azureChatCompletion, isAzureOpenAiConfigured, readAzureOpenAiConfig } from "@/lib/server/azure-openai";

export async function runOpenAiPingJob(): Promise<{
  configured: boolean;
  ok: boolean;
  deployment?: string;
  endpoint?: string;
  response?: string;
  error?: string;
}> {
  if (!isAzureOpenAiConfigured()) {
    return { configured: false, ok: false, error: "Azure OpenAI env vars missing" };
  }

  const config = readAzureOpenAiConfig();
  try {
    const response = await azureChatCompletion(
      [
        { role: "system", content: "Reply with exactly: ok" },
        { role: "user", content: "ping" },
      ],
      { maxTokens: 16 }
    );
    return {
      configured: true,
      ok: /ok/i.test(response),
      deployment: config?.deployment,
      endpoint: config?.endpoint,
      response: response.slice(0, 32),
    };
  } catch (error) {
    return {
      configured: true,
      ok: false,
      deployment: config?.deployment,
      endpoint: config?.endpoint,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
