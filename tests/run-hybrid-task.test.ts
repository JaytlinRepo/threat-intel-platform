import { describe, expect, it, vi } from "vitest";
import { runHybridTask } from "@/lib/ai/run-hybrid-task";

describe("runHybridTask", () => {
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
