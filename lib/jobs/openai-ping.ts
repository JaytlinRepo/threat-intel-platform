import {
  azureChatCompletion,
  isAzureOpenAiConfigured,
  isAzureSonnetConfigured,
  readAzureOpenAiConfig,
  readAzureSonnetDeployment,
} from "@/lib/server/azure-openai";

export async function runOpenAiPingJob(): Promise<{
  configured: boolean;
  ok: boolean;
  deployment?: string;
  endpoint?: string;
  response?: string;
  sonnet?: {
    configured: boolean;
    ok: boolean;
    deployment?: string;
    response?: string;
    error?: string;
  };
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
    const defaultOk = /ok/i.test(response.content);
    let sonnet: Awaited<ReturnType<typeof runOpenAiPingJob>>["sonnet"];

    if (isAzureSonnetConfigured()) {
      const sonnetDeployment = readAzureSonnetDeployment() ?? undefined;
      try {
        const sonnetResponse = await azureChatCompletion(
          [
            { role: "system", content: "Reply with exactly: ok" },
            { role: "user", content: "ping" },
          ],
          { maxTokens: 16, deployment: sonnetDeployment }
        );
        sonnet = {
          configured: true,
          ok: /ok/i.test(sonnetResponse.content),
          deployment: sonnetDeployment,
          response: sonnetResponse.content.slice(0, 32),
        };
      } catch (error) {
        sonnet = {
          configured: true,
          ok: false,
          deployment: sonnetDeployment,
          error: error instanceof Error ? error.message : String(error),
        };
      }
    } else {
      sonnet = { configured: false, ok: true };
    }

    return {
      configured: true,
      ok: defaultOk && sonnet.ok,
      deployment: config?.deployment,
      endpoint: config?.endpoint,
      response: response.content.slice(0, 32),
      sonnet,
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
