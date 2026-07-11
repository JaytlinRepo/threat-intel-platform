import { afterEach, describe, expect, it, vi } from "vitest";
import { McpClient, McpError, connectMcpServer } from "@/lib/server/mcp/client";

function jsonResponse(body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json", ...headers },
  });
}

function sseResponse(body: unknown): Response {
  return new Response(`event: message\ndata: ${JSON.stringify(body)}\n\n`, {
    status: 200,
    headers: { "content-type": "text/event-stream" },
  });
}

afterEach(() => vi.restoreAllMocks());

describe("McpClient", () => {
  const URL = "https://mcp.example.com/rpc";

  it("initializes and sends a well-formed JSON-RPC request with auth", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(jsonResponse({ jsonrpc: "2.0", id: 1, result: { serverInfo: { name: "TI", version: "2" } } }));

    const client = new McpClient({ url: URL, authHeaderValue: "Bearer sk-123" });
    const info = await client.initialize();

    expect(info).toEqual({ name: "TI", version: "2" });
    const [calledUrl, init] = fetchMock.mock.calls[0]!;
    expect(calledUrl).toBe(URL);
    const body = JSON.parse((init as RequestInit).body as string);
    expect(body).toMatchObject({ jsonrpc: "2.0", method: "initialize" });
    expect((init as RequestInit).headers).toMatchObject({ Authorization: "Bearer sk-123" });
  });

  it("lists tools and drops malformed entries", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse({
        jsonrpc: "2.0",
        id: 1,
        result: {
          tools: [
            { name: "shodan_host", description: "Look up an IP on Shodan", inputSchema: { type: "object" } },
            { description: "no name — dropped" },
            { name: "urlscan_search" },
          ],
        },
      })
    );

    const tools = await new McpClient({ url: URL }).listTools();
    expect(tools.map((t) => t.name)).toEqual(["shodan_host", "urlscan_search"]);
    expect(tools[0]!.description).toContain("Shodan");
  });

  it("parses an SSE-framed tool result", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      sseResponse({ jsonrpc: "2.0", id: 1, result: { content: [{ type: "text", text: "malicious" }] } })
    );

    const result = await new McpClient({ url: URL }).callTool("shodan_host", { ip: "1.2.3.4" });
    expect(result.content[0]).toEqual({ type: "text", text: "malicious" });
    expect(result.isError).toBe(false);
  });

  it("surfaces JSON-RPC errors and HTTP failures as McpError", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse({ jsonrpc: "2.0", id: 1, error: { code: -32601, message: "Method not found" } })
    );
    await expect(new McpClient({ url: URL }).listTools()).rejects.toBeInstanceOf(McpError);

    vi.restoreAllMocks();
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("nope", { status: 502 }));
    await expect(new McpClient({ url: URL }).listTools()).rejects.toThrow(/HTTP 502/);
  });

  it("refuses SSRF-risky server URLs before fetching", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch");
    await expect(
      new McpClient({ url: "http://169.254.169.254/rpc" }).initialize()
    ).rejects.toBeInstanceOf(McpError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("connectMcpServer returns serverInfo + tools", async () => {
    // Route by JSON-RPC method — the fire-and-forget "initialized" notification
    // races with tools/list, so call-order mocking is unreliable.
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
      const method = JSON.parse((init as RequestInit).body as string).method;
      if (method === "initialize") {
        return jsonResponse({ jsonrpc: "2.0", id: 1, result: { serverInfo: { name: "TI" } } });
      }
      if (method === "tools/list") {
        return jsonResponse({ jsonrpc: "2.0", id: 2, result: { tools: [{ name: "lookup" }] } });
      }
      return jsonResponse({ jsonrpc: "2.0", result: {} });
    });

    const conn = await connectMcpServer({ url: URL });
    expect(conn.serverInfo.name).toBe("TI");
    expect(conn.tools.map((t) => t.name)).toEqual(["lookup"]);
  });
});
