import { describe, expect, it, vi } from "vitest";
import { replanWebSearchQuery } from "@/lib/agent/loop/replan-query";
import { runResearchDeliverLoop } from "@/lib/agent/loop/research-loop";
import { AGENT_RESEARCH_LOOP_MAX_ITERATIONS } from "@/lib/agent/loop/types";
import { classifyResearchGoal, verifyResearchGoal } from "@/lib/agent/loop/verify-goal";
import { runAgentResearchTools } from "@/lib/agent/research-tools/run-research-tools";

describe("classifyResearchGoal", () => {
  it("classifies CVE and threat-actor questions", () => {
    expect(classifyResearchGoal("what is CVE-2024-3400", { question: "", surface: "platform" })).toBe(
      "cve"
    );
    expect(classifyResearchGoal("tell me about APT29", { question: "", surface: "platform" })).toBe(
      "threat_actor"
    );
  });

  it("classifies bare technique IDs as technique goals", () => {
    expect(classifyResearchGoal("t1560", { question: "", surface: "platform" })).toBe("technique");
  });
});

describe("verifyResearchGoal", () => {
  it("passes when structured claims are present", () => {
    const bundle = runAgentResearchTools("tell me about APT29");
    const verification = verifyResearchGoal({
      question: "tell me about APT29",
      ctx: { question: "tell me about APT29", surface: "platform" },
      bundle,
      webCitations: [],
      webOk: false,
    });
    expect(verification.met).toBe(true);
    expect(verification.kind).toBe("threat_actor");
  });

  it("fails when neither claims nor citations exist", () => {
    const verification = verifyResearchGoal({
      question: "tell me about APT29",
      ctx: { question: "tell me about APT29", surface: "platform" },
      bundle: { tools: [], claims: [] },
      webCitations: [],
      webOk: false,
    });
    expect(verification.met).toBe(false);
    expect(verification.missing.length).toBeGreaterThan(0);
  });

  it("passes on open-web citations alone", () => {
    const verification = verifyResearchGoal({
      question: "tell me about APT29",
      ctx: { question: "tell me about APT29", surface: "platform" },
      bundle: { tools: [], claims: [] },
      webCitations: [{ title: "APT29 report", url: "https://example.com/apt29" }],
      webOk: true,
    });
    expect(verification.met).toBe(true);
  });

  it("requires MITRE reference for bare technique IDs — web alone is insufficient", () => {
    const verification = verifyResearchGoal({
      question: "t1560",
      ctx: { question: "t1560", surface: "platform" },
      bundle: { tools: [], claims: [] },
      webCitations: [{ title: "Random blog", url: "https://example.com/blog" }],
      webOk: true,
    });
    expect(verification.met).toBe(false);
    expect(verification.missing).toContain("MITRE ATT&CK technique reference");
  });

  it("passes bare technique IDs when MITRE claim is present", () => {
    const bundle = runAgentResearchTools("t1560");
    const verification = verifyResearchGoal({
      question: "t1560",
      ctx: { question: "t1560", surface: "platform" },
      bundle,
      webCitations: [],
      webOk: false,
    });
    expect(verification.met).toBe(true);
    expect(bundle.tools.some((tool) => tool.toolId === "mitre_technique_lookup")).toBe(true);
  });
});

describe("replanWebSearchQuery", () => {
  it("broadens the query when open-web citations are missing", () => {
    const next = replanWebSearchQuery({
      question: "tell me about scattered spider",
      currentQuery: "Scattered Spider threat actor",
      verification: {
        met: false,
        kind: "threat_actor",
        criteria: [],
        missing: ["Open-web reporting citations"],
      },
      priorQueries: ["Scattered Spider threat actor"],
    });
    expect(next).toBeTruthy();
    expect(next!.toLowerCase()).toContain("threat intelligence");
  });

  it("returns null when every broadened query was already tried", () => {
    const current = "apt29 MITRE ATT&CK reference";
    const prior = [
      current,
      `${current} threat intelligence report`,
      `${current} security advisory analysis`,
      `${current} MITRE ATT&CK reference`,
      "tell me about APT29 threat intelligence",
    ];
    const next = replanWebSearchQuery({
      question: "tell me about APT29",
      currentQuery: current,
      verification: {
        met: false,
        kind: "threat_actor",
        criteria: [],
        missing: ["Open-web reporting citations"],
      },
      priorQueries: prior,
    });
    expect(next).toBeNull();
  });
});

describe("runResearchDeliverLoop", () => {
  it("stops on first iteration when goal is met from research tools", async () => {
    const webSearch = vi.fn().mockResolvedValue({ ok: true, citations: [] });
    const result = await runResearchDeliverLoop({
      question: "tell me about APT29",
      initialWebQuery: "APT29 threat actor",
      researchContext: { question: "tell me about APT29", surface: "platform" },
      webSearch,
      newToolStepId: () => "tool_1",
    });

    expect(result.terminal).toBe("goal_met");
    expect(result.iterations.length).toBe(1);
    expect(webSearch).toHaveBeenCalledTimes(1);
    expect(result.toolSteps.some((step) => step.label === "Verify research goal")).toBe(true);
  });

  it("iterates web search when goal is not met", async () => {
    const webSearch = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, citations: [] })
      .mockResolvedValueOnce({
        ok: true,
        citations: [{ title: "APT29", url: "https://example.com/apt29" }],
      });

    const result = await runResearchDeliverLoop({
      question: "tell me about UNKNOWN_ACTOR_XYZ",
      initialWebQuery: "UNKNOWN_ACTOR_XYZ threat actor",
      researchContext: { question: "tell me about UNKNOWN_ACTOR_XYZ", surface: "platform" },
      webSearch,
      newToolStepId: () => "tool_1",
    });

    expect(result.terminal).toBe("goal_met");
    expect(result.iterations.length).toBe(2);
    expect(webSearch).toHaveBeenCalledTimes(2);
    expect(result.webCitations.length).toBeGreaterThan(0);
  });

  it("respects the max iteration cap", async () => {
    const webSearch = vi.fn().mockResolvedValue({ ok: true, citations: [] });
    const result = await runResearchDeliverLoop({
      question: "tell me about UNKNOWN_ACTOR_XYZ",
      initialWebQuery: "UNKNOWN_ACTOR_XYZ",
      researchContext: { question: "tell me about UNKNOWN_ACTOR_XYZ", surface: "platform" },
      webSearch,
      newToolStepId: () => "tool_1",
    });

    expect(result.iterations.length).toBeLessThanOrEqual(AGENT_RESEARCH_LOOP_MAX_ITERATIONS);
    expect(["max_iterations", "no_replan"]).toContain(result.terminal);
  });
});
