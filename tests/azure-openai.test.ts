import { describe, expect, it } from "vitest";
import {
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
