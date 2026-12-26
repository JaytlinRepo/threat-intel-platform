import { describe, expect, it } from "vitest";
import { handleLookupMcpJsonRpc } from "@/lib/lookup/mcp/server";
import { LOOKUP_MCP_TOOLS, callLookupMcpTool } from "@/lib/lookup/mcp/tools";
import { toLookupMcpSession } from "@/lib/lookup/mcp/dto";

describe("Lookup MCP protocol", () => {
  const actor = { userId: "u_test", tenantId: "t_test" };

  it("advertises the core tools", () => {
    const names = LOOKUP_MCP_TOOLS.map((tool) => tool.name);
    expect(names).toContain("parse_indicators");
    expect(names).toContain("lookup_indicator");
    expect(names).toContain("bulk_lookup_indicators");
    expect(names).toContain("get_lookup_session");
    expect(names).toContain("list_lookup_history");
    expect(names).toContain("get_lookup_report");
    expect(names).toContain("export_lookup");
    expect(names).toContain("export_bulk_lookup");
    expect(names).toContain("suggest_indicators");
  });

  it("handles initialize", async () => {
    const result = await handleLookupMcpJsonRpc(
      actor,
      {
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-06-18",
          capabilities: {},
          clientInfo: { name: "test", version: "1.0.0" },
        },
      },
      null
    );
    expect(result.kind).toBe("json");
    if (result.kind !== "json") return;
    const body = result.body as {
      result?: { serverInfo?: { name?: string; version?: string }; protocolVersion?: string };
    };
    expect(body.result?.serverInfo?.name).toBe("intellescope-lookup");
    expect(body.result?.serverInfo?.version).toBe("1.2.0");
    expect(body.result?.protocolVersion).toBe("2025-06-18");
    expect(result.sessionId).toBeTruthy();
  });

  it("lists tools", async () => {
    const result = await handleLookupMcpJsonRpc(
      actor,
      { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} },
      "sess_1"
    );
    expect(result.kind).toBe("json");
    if (result.kind !== "json") return;
    const body = result.body as { result?: { tools?: { name: string }[] } };
    expect(body.result?.tools?.length).toBe(LOOKUP_MCP_TOOLS.length);
  });

  it("returns method not found for unknown methods", async () => {
    const result = await handleLookupMcpJsonRpc(
      actor,
      { jsonrpc: "2.0", id: 3, method: "resources/list", params: {} },
      "sess_1"
    );
    expect(result.kind).toBe("json");
    if (result.kind !== "json") return;
    const body = result.body as { error?: { code: number } };
    expect(body.error?.code).toBe(-32601);
  });

  it("returns an error tool result for unknown tools without hitting persistence", async () => {
    const result = await callLookupMcpTool(actor, "not_a_tool", {});
    expect(result.isError).toBe(true);
    expect(result.content[0]?.text).toContain("Unknown tool");
  });

  it("parse_indicators defangs pasted alert text without billing", async () => {
    const result = await callLookupMcpTool(actor, "parse_indicators", {
      text: "see hxxp://evil[.]example/path and 203.0.113.45",
    });
    expect(result.isError).toBeFalsy();
    const payload = JSON.parse(result.content[0]?.text ?? "{}") as {
      values?: string[];
      count?: number;
    };
    expect(payload.count).toBeGreaterThanOrEqual(2);
    expect(payload.values?.some((v) => v.includes("evil.example"))).toBe(true);
    expect(payload.values).toContain("203.0.113.45");
  });

  it("bulk_lookup_indicators requires values or text", async () => {
    const result = await callLookupMcpTool(actor, "bulk_lookup_indicators", {});
    expect(result.isError).toBe(true);
    expect(result.content[0]?.text).toContain("values[] or text");
  });

  it("refuses ephemeral bulk session ids on get and export", async () => {
    const getResult = await callLookupMcpTool(actor, "get_lookup_session", {
      sessionId: "ephemeral:abc",
    });
    expect(getResult.isError).toBe(true);
    expect(getResult.content[0]?.text).toContain("not saved");

    const exportResult = await callLookupMcpTool(actor, "export_bulk_lookup", {
      sessionIds: ["ephemeral:abc", "ephemeral:def"],
    });
    expect(exportResult.isError).toBe(true);
    expect(exportResult.content[0]?.text).toContain("exportFormat");
  });

  it("compacts session payloads for MCP clients", () => {
    const payload = toLookupMcpSession({
      id: "ls_1",
      indicatorType: "ip",
      value: "1.2.3.4",
      normalizedValue: "1.2.3.4",
      enrichment: {
        indicatorType: "ip",
        indicatorValue: "1.2.3.4",
        sources: [
          {
            kind: "virustotal",
            displayName: "VirusTotal",
            vendor: "VirusTotal",
            status: "success",
            claims: [],
          },
        ],
        claims: [
          {
            externalId: "e1",
            indicatorType: "ip",
            indicatorValue: "1.2.3.4",
            claimType: "reputation_assertion",
            claimSummary: "example",
            sourceConfidence: 0.5,
            observedAt: "2026-01-01T00:00:00.000Z",
            assertedAt: "2026-01-01T00:00:00.000Z",
            signal: "supporting",
          },
        ],
        filledClaimTypes: [],
        durationMs: 10,
      },
      brief: null,
      mitreTechniqueIds: ["T1071"],
      inferredActivityClass: "c2",
      notes: null,
      analystOutcome: null,
      lastManualEnrichmentAt: null,
      createdAt: "2026-01-01T00:00:00.000Z",
      lastViewedAt: "2026-01-01T00:00:00.000Z",
      verdict: null,
      verdictEvidence: [],
      verdictSources: [],
      verdictChip: {
        score: 500,
        uncertaintyLow: 400,
        uncertaintyHigh: 600,
        completeness: 0.5,
        confidence: 0.6,
        severity: "medium",
      },
      traits: [],
      tags: ["example"],
      intelProfile: null,
      glanceWhy: null,
    });

    expect(payload.sessionId).toBe("ls_1");
    expect(payload.score?.score).toBe(500);
    expect(payload.sources).toHaveLength(1);
    expect(payload.claims[0]?.claimSummary).toBe("example");
  });
});
