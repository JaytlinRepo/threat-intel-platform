// LLM-planned tool loop contracts. The planner (Sonnet via agent.plan_tools)
// only selects tools; execution stays deterministic. Parse failures and empty
// plans return null so platform-deliver falls back to the code-planned path.

import { describe, expect, it } from "vitest";
import { runLlmToolLoop } from "@/lib/agent/loop/llm-tool-loop";
import type { AgentResearchRunContext } from "@/lib/agent/research-tools/context";
import { makeIndicator, makeEvidence, makeSource } from "@/tests/fixtures";

const tenant = {
  indicators: [
    makeIndicator({
      id: "ind_1",
      value: "203.0.113.50",
      type: "ip" as const,
      state: "published" as const,
      tags: ["apt29"],
      threatGroupIds: ["tg_apt29"],
    }),
  ],
  evidence: [
    makeEvidence({
      id: "ev_1",
      subjectId: "ind_1",
      subjectKind: "indicator",
      sourceId: "src_vt",
    }),
  ],
  sources: { src_vt: makeSource({ id: "src_vt", name: "VirusTotal" }) },
  cases: [],
  threatGroups: [],
};

const baseCtx: AgentResearchRunContext = {
  question: "Which of our indicators are tied to APT29?",
  surface: "workbench",
  tenant,
};

function newIdFactory() {
  let n = 0;
  return () => `step_${(n += 1)}`;
}

const noWeb = async () => ({ ok: false as const });

describe("runLlmToolLoop", () => {
  it("executes planner-selected tools and returns claims + tool steps", async () => {
    let rounds = 0;
    const result = await runLlmToolLoop({
      question: baseCtx.question,
      researchContext: baseCtx,
      webSearch: noWeb,
      newToolStepId: newIdFactory(),
      planFn: async () => {
        rounds += 1;
        if (rounds === 1) {
          return JSON.stringify({
            goal: "find tenant APT29 indicators",
            calls: [
              { tool: "tenant_search", query: "tagged apt29" },
              { tool: "mitre_group_lookup", query: "APT29" },
            ],
          });
        }
        return JSON.stringify({ done: true });
      },
    });

    expect(result).not.toBeNull();
    expect(result!.goal).toBe("find tenant APT29 indicators");
    expect(result!.bundle.claims.length).toBeGreaterThan(0);
    expect(
      result!.bundle.claims.some((claim) => claim.fact.includes("203.0.113.50"))
    ).toBe(true);
    expect(result!.toolSteps.length).toBeGreaterThanOrEqual(2);
  });

  it("invokes the web search callback for web_search calls", async () => {
    const queries: string[] = [];
    let rounds = 0;
    const result = await runLlmToolLoop({
      question: "latest APT29 advisories",
      researchContext: { question: "latest APT29 advisories", surface: "workbench", tenant },
      webSearch: async (query) => {
        queries.push(query);
        return {
          ok: true,
          citations: [{ title: "CISA advisory", url: "https://cisa.gov/a1", snippet: "x" }],
        };
      },
      newToolStepId: newIdFactory(),
      planFn: async () => {
        rounds += 1;
        return rounds === 1
          ? JSON.stringify({ calls: [{ tool: "web_search", query: "APT29 advisory 2026" }] })
          : JSON.stringify({ done: true });
      },
    });

    expect(queries).toEqual(["APT29 advisory 2026"]);
    expect(result?.webCitations).toHaveLength(1);
  });

  it("returns null on unparseable planner output (caller falls back)", async () => {
    const result = await runLlmToolLoop({
      question: baseCtx.question,
      researchContext: baseCtx,
      webSearch: noWeb,
      newToolStepId: newIdFactory(),
      planFn: async () => "I think you should search the workbench.",
    });
    expect(result).toBeNull();
  });

  it("returns null when the planner selects nothing on round one", async () => {
    const result = await runLlmToolLoop({
      question: baseCtx.question,
      researchContext: baseCtx,
      webSearch: noWeb,
      newToolStepId: newIdFactory(),
      planFn: async () => JSON.stringify({ calls: [] }),
    });
    expect(result).toBeNull();
  });

  it("ignores unknown tools and dedupes repeated calls", async () => {
    let rounds = 0;
    const result = await runLlmToolLoop({
      question: baseCtx.question,
      researchContext: baseCtx,
      webSearch: noWeb,
      newToolStepId: newIdFactory(),
      planFn: async () => {
        rounds += 1;
        if (rounds === 1) {
          return JSON.stringify({
            calls: [
              { tool: "delete_everything", query: "x" },
              { tool: "tenant_search", query: "tagged apt29" },
              { tool: "tenant_search", query: "tagged apt29" },
            ],
          });
        }
        return JSON.stringify({ done: true });
      },
    });

    expect(result).not.toBeNull();
    // one deduped tenant_search execution → exactly one tool step
    expect(result!.toolSteps).toHaveLength(1);
    expect(result!.toolSteps[0].label).toBe("Workbench search");
  });

  it("survives a planner failure on round two, keeping round-one results", async () => {
    let rounds = 0;
    const result = await runLlmToolLoop({
      question: baseCtx.question,
      researchContext: baseCtx,
      webSearch: noWeb,
      newToolStepId: newIdFactory(),
      planFn: async () => {
        rounds += 1;
        if (rounds === 1) {
          return JSON.stringify({
            calls: [{ tool: "tenant_search", query: "tagged apt29" }],
          });
        }
        throw new Error("gateway timeout");
      },
    });

    expect(result).not.toBeNull();
    expect(result!.bundle.claims.length).toBeGreaterThan(0);
  });

  it("filters tools by surface availability — no tenant tools without tenant data", async () => {
    let seenSystem = "";
    await runLlmToolLoop({
      question: "APT29 profile",
      researchContext: { question: "APT29 profile", surface: "analyst_ide" },
      webSearch: noWeb,
      newToolStepId: newIdFactory(),
      planFn: async (messages) => {
        seenSystem = messages[0]?.content ?? "";
        return JSON.stringify({ calls: [] });
      },
    });
    expect(seenSystem).not.toContain("tenant_search:");
    expect(seenSystem).toContain("mitre_group_lookup");
    expect(seenSystem).toContain("web_search");
  });
});
