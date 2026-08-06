import { describe, expect, it, vi } from "vitest";
import { runHybridTask } from "@/lib/ai/run-hybrid-task";

const { completeForTask } = vi.hoisted(() => ({ completeForTask: vi.fn() }));

vi.mock("@/lib/ai/model-gateway", () => ({
  completeForTask,
  isTaskModelAvailable: () => true,
}));
vi.mock("@/lib/server/azure-openai", () => ({
  isAzureOpenAiConfigured: () => Boolean(process.env.AZURE_OPENAI_API_KEY),
}));

describe("runHybridTask", () => {
  it("rethrows when the caller's signal aborted, instead of returning the stale baseline", async () => {
    vi.stubEnv("AZURE_OPENAI_API_KEY", "test-key");
    const controller = new AbortController();
    controller.abort();
    completeForTask.mockRejectedValueOnce(
      new DOMException("The operation was aborted.", "AbortError")
    );

    await expect(
      runHybridTask({
        task: "chart.insight",
        buildDeterministic: () => "local insight",
        buildAzureRequest: () => ({ messages: [{ role: "user", content: "x" }] }),
        parseAzure: () => "azure insight",
        signal: controller.signal,
      })
    ).rejects.toThrow(/aborted/i);

    vi.unstubAllEnvs();
  });

  it("degrades to deterministic on an internal failure with no caller abort", async () => {
    vi.stubEnv("AZURE_OPENAI_API_KEY", "test-key");
    completeForTask.mockRejectedValueOnce(new Error("azure 500"));

    const result = await runHybridTask({
      task: "chart.insight",
      buildDeterministic: () => "local insight",
      buildAzureRequest: () => ({ messages: [{ role: "user", content: "x" }] }),
      parseAzure: () => "azure insight",
    });

    expect(result).toEqual({
      value: "local insight",
      source: "deterministic",
      configured: true,
    });

    vi.unstubAllEnvs();
  });

  it("returns deterministic when Azure is not configured", async () => {
    vi.stubEnv("AZURE_OPENAI_ENDPOINT", "");
    vi.stubEnv("AZURE_OPENAI_API_KEY", "");
    vi.stubEnv("AZURE_OPENAI_DEPLOYMENT", "");

    const result = await runHybridTask({
      task: "chart.insight",
      buildDeterministic: () => "local insight",
      buildAzureRequest: () => ({
        messages: [{ role: "user", content: "test" }],
      }),
      parseAzure: () => "azure insight",
    });

    expect(result).toEqual({
      value: "local insight",
      source: "deterministic",
      configured: false,
    });

    vi.unstubAllEnvs();
  });
});
