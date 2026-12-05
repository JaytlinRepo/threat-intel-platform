import { describe, expect, it, vi } from "vitest";
import { AZURE_SONNET_46_MODEL_ID } from "@/lib/ai/model-ids";
import { resolveModelChain, TASK_PROFILES } from "@/lib/ai/task-profiles";
import { completeForTask, isTaskModelAvailable } from "@/lib/ai/model-gateway";

describe("task profiles", () => {
  it("uses auto chain from task profile", () => {
    expect(resolveModelChain("coach.assess", "auto")).toEqual(
      TASK_PROFILES["coach.assess"].models
    );
  });

  it("prefers Sonnet 4.6 for agent synthesis when auto", () => {
    expect(resolveModelChain("agent.synthesize", "auto")[0]).toBe(AZURE_SONNET_46_MODEL_ID);
  });

  it("pins a single model when not auto", () => {
    expect(resolveModelChain("agent.ask", "azure:default")).toEqual(["azure:default"]);
  });

  it("defines profiles for every bounded task", () => {
    expect(TASK_PROFILES["search.interpret.entity"]).toBeDefined();
    expect(TASK_PROFILES["brief.synthesize"].maxTokens).toBe(2500);
  });
});

describe("completeForTask", () => {
  it("throws when no provider is configured", async () => {
    vi.stubEnv("AZURE_OPENAI_ENDPOINT", "");
    vi.stubEnv("AZURE_OPENAI_API_KEY", "");
    vi.stubEnv("AZURE_OPENAI_DEPLOYMENT", "");
    vi.stubEnv("AZURE_OPENAI_DEPLOYMENT_SONNET", "");

    await expect(
      completeForTask({
        task: "chart.insight",
        messages: [{ role: "user", content: "test" }],
      })
    ).rejects.toThrow(/No model available/);

    vi.unstubAllEnvs();
  });

  it("treats Sonnet as unavailable without AZURE_OPENAI_DEPLOYMENT_SONNET", () => {
    vi.stubEnv("AZURE_OPENAI_ENDPOINT", "https://example.services.ai.azure.com/openai/v1/responses");
    vi.stubEnv("AZURE_OPENAI_API_KEY", "test-key");
    vi.stubEnv("AZURE_OPENAI_DEPLOYMENT", "gpt-4.1-mini");
    vi.stubEnv("AZURE_OPENAI_DEPLOYMENT_SONNET", "");

    expect(isTaskModelAvailable("agent.synthesize", AZURE_SONNET_46_MODEL_ID)).toBe(false);
    expect(isTaskModelAvailable("agent.synthesize", "auto")).toBe(true);

    vi.unstubAllEnvs();
  });

  it("does not chain-fallback to a weaker model on a 429 rate limit", async () => {
    vi.stubEnv("AZURE_OPENAI_ENDPOINT", "https://example.services.ai.azure.com/openai/v1/responses");
    vi.stubEnv("AZURE_OPENAI_API_KEY", "test-key");
    vi.stubEnv("AZURE_OPENAI_DEPLOYMENT", "gpt-4.1-mini");
    vi.stubEnv("AZURE_OPENAI_DEPLOYMENT_SONNET", "claude-sonnet-4-6");

    // "agent.synthesize" auto-resolves to [Sonnet, default] — two chain hops
    // if the gateway were to fall back.
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      headers: new Headers({ "retry-after": "5" }),
      text: async () => "rate limited",
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      completeForTask({
        task: "agent.synthesize",
        messages: [{ role: "user", content: "test" }],
      })
    ).rejects.toMatchObject({ name: "AzureOpenAiRateLimitError", retryAfterSeconds: 5 });

    expect(fetchMock).toHaveBeenCalledTimes(1);

    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
});
