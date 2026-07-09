import { describe, expect, it, vi } from "vitest";
import {
  isAzureSonnetConfigured,
  readAzureSonnetDeployment,
  resolveAzureResponsesUrl,
  usesAzureResponsesApi,
} from "@/lib/server/azure-openai";

describe("resolveAzureResponsesUrl", () => {
  it("keeps a full Foundry responses URI", () => {
    expect(
      resolveAzureResponsesUrl(
        "https://threatggrid-resource.services.ai.azure.com/openai/v1/responses"
      )
    ).toBe("https://threatggrid-resource.services.ai.azure.com/openai/v1/responses");
  });

  it("appends /openai/v1/responses to a Foundry base URL", () => {
    expect(resolveAzureResponsesUrl("https://foo.services.ai.azure.com")).toBe(
      "https://foo.services.ai.azure.com/openai/v1/responses"
    );
  });

  it("appends /responses to an /openai/v1 base", () => {
    expect(resolveAzureResponsesUrl("https://foo.openai.azure.com/openai/v1")).toBe(
      "https://foo.openai.azure.com/openai/v1/responses"
    );
  });
});

describe("usesAzureResponsesApi", () => {
  it("detects Foundry and v1 endpoints", () => {
    expect(usesAzureResponsesApi("https://x.services.ai.azure.com")).toBe(true);
    expect(usesAzureResponsesApi("https://x.openai.azure.com/openai/v1/responses")).toBe(
      true
    );
    expect(usesAzureResponsesApi("https://x.openai.azure.com")).toBe(false);
  });
});

describe("Azure Sonnet deployment", () => {
  it("reads AZURE_OPENAI_DEPLOYMENT_SONNET when set", () => {
    vi.stubEnv("AZURE_OPENAI_ENDPOINT", "https://example.services.ai.azure.com/openai/v1/responses");
    vi.stubEnv("AZURE_OPENAI_API_KEY", "test-key");
    vi.stubEnv("AZURE_OPENAI_DEPLOYMENT", "gpt-4.1-mini");
    vi.stubEnv("AZURE_OPENAI_DEPLOYMENT_SONNET", "claude-sonnet-4-6");

    expect(readAzureSonnetDeployment()).toBe("claude-sonnet-4-6");
    expect(isAzureSonnetConfigured()).toBe(true);

    vi.unstubAllEnvs();
  });
});
