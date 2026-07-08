import { describe, expect, it, vi } from "vitest";
import { resolveModelChain, TASK_PROFILES } from "@/lib/ai/task-profiles";
import { completeForTask } from "@/lib/ai/model-gateway";

describe("task profiles", () => {
  it("uses auto chain from task profile", () => {
    expect(resolveModelChain("coach.assess", "auto")).toEqual(
      TASK_PROFILES["coach.assess"].models
    );
  });

  it("pins a single model when not auto", () => {
    expect(resolveModelChain("agent.ask", "azure:default")).toEqual(["azure:default"]);
  });

  it("defines profiles for every bounded task", () => {
    expect(TASK_PROFILES["search.interpret.entity"]).toBeDefined();
    expect(TASK_PROFILES["brief.synthesize"].maxTokens).toBe(800);
  });
});

describe("completeForTask", () => {
  it("throws when no provider is configured", async () => {
    vi.stubEnv("AZURE_OPENAI_ENDPOINT", "");
    vi.stubEnv("AZURE_OPENAI_API_KEY", "");
    vi.stubEnv("AZURE_OPENAI_DEPLOYMENT", "");

    await expect(
      completeForTask({
        task: "chart.insight",
        messages: [{ role: "user", content: "test" }],
      })
    ).rejects.toThrow(/No model available/);

    vi.unstubAllEnvs();
  });
});
