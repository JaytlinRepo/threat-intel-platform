import { describe, expect, it, vi } from "vitest";
import { mapQueryToArgs, mcpResultToClaims } from "@/lib/agent/mcp-tool-mapping";
import {
  buildMcpPlannerCallId,
  runLlmToolLoop,
  type LoopMcpTool,
} from "@/lib/agent/loop/llm-tool-loop";

describe("mapQueryToArgs", () => {
  it("fills a preferred string property", () => {
    expect(mapQueryToArgs({ type: "object", properties: { ip: { type: "string" } } }, "1.2.3.4")).toEqual({
      ip: "1.2.3.4",
    });
  });

  it("falls back to a required string property", () => {
    const schema = { type: "object", properties: { foo: { type: "string" } }, required: ["foo"] };
    expect(mapQueryToArgs(schema, "x")).toEqual({ foo: "x" });
  });

  it("defaults to { query } when no schema or no string props", () => {
    expect(mapQueryToArgs(undefined, "hello")).toEqual({ query: "hello" });
    expect(mapQueryToArgs({ type: "object", properties: {} }, "hi")).toEqual({ query: "hi" });
  });
});

describe("mcpResultToClaims", () => {
  it("folds text blocks into a single sourced claim", () => {
    const { claims, isError } = mcpResultToClaims(
      { content: [{ type: "text", text: "open ports: 22, 80" }, { type: "text", text: "asn 13335" }] },
      "Shodan",
      "host"
    );
    expect(isError).toBe(false);
    expect(claims).toHaveLength(1);
    expect(claims[0]!.source).toContain("Shodan · host");
    expect(claims[0]!.fact).toContain("open ports");
    expect(claims[0]!.fact).toContain("asn 13335");
  });

  it("returns no claims for empty content", () => {
    expect(mcpResultToClaims({ content: [] }, "S", "t").claims).toEqual([]);
  });
});

describe("runLlmToolLoop with MCP tools", () => {
  it("plans an MCP tool, executes it, and folds its claims into the bundle", async () => {
    const callId = buildMcpPlannerCallId("srv1", "shodan_host");
    const mcpTools: LoopMcpTool[] = [
      { callId, serverId: "srv1", serverName: "Shodan", toolName: "shodan_host", description: "Host lookup" },
    ];

    const planFn = vi
      .fn()
      .mockResolvedValueOnce(JSON.stringify({ goal: "check host", calls: [{ tool: callId, query: "1.2.3.4" }] }))
      .mockResolvedValueOnce(JSON.stringify({ done: true }));

    const runMcpTool = vi.fn().mockResolvedValue({
      ok: true,
      label: "Shodan · shodan_host",
      claims: [{ source: "Shodan · shodan_host", fact: "ports 22,80 open; tagged c2" }],
    });

    let n = 0;
    const result = await runLlmToolLoop({
      question: "what does shodan say about 1.2.3.4?",
      researchContext: { question: "what does shodan say about 1.2.3.4?", surface: "analyst_ide", messages: [] },
      webSearch: vi.fn().mockResolvedValue({ ok: true, citations: [] }),
      newToolStepId: () => `s${n++}`,
      planFn,
      mcpTools,
      runMcpTool,
    });

    expect(runMcpTool).toHaveBeenCalledWith({ serverId: "srv1", toolName: "shodan_host", query: "1.2.3.4" });
    expect(result).not.toBeNull();
    const facts = result!.bundle.claims.map((c) => c.fact);
    expect(facts.some((f) => f.includes("ports 22,80"))).toBe(true);
    expect(result!.toolSteps.some((s) => s.label.includes("Shodan"))).toBe(true);
  });

  it("ignores MCP tools when no runMcpTool executor is provided", async () => {
    const callId = buildMcpPlannerCallId("srv1", "shodan_host");
    const planFn = vi.fn().mockResolvedValueOnce(JSON.stringify({ calls: [{ tool: callId, query: "1.2.3.4" }] }));

    let n = 0;
    const result = await runLlmToolLoop({
      question: "q",
      researchContext: { question: "q", surface: "analyst_ide", messages: [] },
      webSearch: vi.fn().mockResolvedValue({ ok: true, citations: [] }),
      newToolStepId: () => `s${n++}`,
      planFn,
      mcpTools: [{ callId, serverId: "srv1", serverName: "Shodan", toolName: "shodan_host" }],
      // no runMcpTool → the tool isn't offered to the planner and can't run
    });

    // The only planned call was an unavailable MCP tool → nothing ran → null.
    expect(result).toBeNull();
  });
});
