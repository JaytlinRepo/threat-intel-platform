import { describe, expect, it, vi } from "vitest";
import { runSubAgentsParallel } from "@/lib/ai/sub-agents/run-sub-agents";
import type { SubAgentWorker } from "@/lib/ai/sub-agents/types";

type DemoInput = { value: string };
type DemoOutputs = {
  "brief.synthesis": string;
  "brief.steps": string;
  "brief.thinking": string;
};

describe("runSubAgentsParallel", () => {
  it("runs specialists in parallel and records per-worker results", async () => {
    const workers: Array<SubAgentWorker<DemoInput, string>> = [
      {
        id: "brief.synthesis",
        task: "brief.synthesize",
        description: "test synthesis",
        run: async (input) => `syn:${input.value}`,
      },
      {
        id: "brief.steps",
        task: "brief.steps",
        description: "test steps",
        run: async () => "steps",
      },
      {
        id: "brief.thinking",
        task: "brief.thinking",
        description: "test thinking",
        run: async () => null,
      },
    ];

    const result = await runSubAgentsParallel<DemoInput, DemoOutputs>(
      "test.orchestrator",
      workers,
      { value: "evil.example" }
    );

    expect(result.workers["brief.synthesis"].output).toBe("syn:evil.example");
    expect(result.workers["brief.synthesis"].source).toBe("azure");
    expect(result.workers["brief.steps"].output).toBe("steps");
    expect(result.workers["brief.thinking"].output).toBeNull();
    expect(result.workers["brief.thinking"].source).toBe("skipped");
  });

  it("skips workers when the abort signal is already set", async () => {
    const controller = new AbortController();
    controller.abort();

    const workers: Array<SubAgentWorker<DemoInput, string>> = [
      {
        id: "brief.synthesis",
        task: "brief.synthesize",
        description: "test synthesis",
        run: vi.fn(async () => "should-not-run"),
      },
    ];

    const result = await runSubAgentsParallel<DemoInput, DemoOutputs>(
      "test.orchestrator",
      workers,
      { value: "x" },
      controller.signal
    );

    expect(workers[0].run).not.toHaveBeenCalled();
    expect(result.workers["brief.synthesis"].source).toBe("skipped");
    expect(result.workers["brief.synthesis"].error).toBe("aborted");
  });
});
