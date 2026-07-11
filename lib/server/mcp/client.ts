// Minimal MCP client over the Streamable-HTTP transport — a fetch-based
// JSON-RPC 2.0 caller (initialize / tools/list / tools/call). Deliberately no
// SDK: it must run on both Node and Cloudflare Workers, so only `fetch` is used.
// Remote MCP output is UNTRUSTED — callers frame it as data, never instructions.

import { isUnsafeArticleUrl } from "@/lib/agent/article-link";
import type {
  McpConnection,
  McpServerInfo,
  McpToolDef,
  McpToolResult,
} from "./types";

const PROTOCOL_VERSION = "2025-06-18";
const DEFAULT_TIMEOUT_MS = 15_000;
const MAX_RESPONSE_BYTES = 512 * 1024;

export interface McpClientOptions {
  url: string;
  /** Header carrying auth, e.g. "Authorization" (default) or "X-Api-Key". */
  authHeaderName?: string;
  /** Full header value, e.g. "Bearer sk-…". Omitted → no auth header. */
  authHeaderValue?: string;
  timeoutMs?: number;
}

type JsonRpcResponse = {
  jsonrpc: "2.0";
  id?: number | string;
  result?: unknown;
  error?: { code: number; message: string };
};

export class McpError extends Error {}

export class McpClient {
  private sessionId: string | null = null;
  private nextId = 1;

  constructor(private readonly opts: McpClientOptions) {}

  private headers(): Record<string, string> {
    const h: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": PROTOCOL_VERSION,
    };
    if (this.opts.authHeaderValue) {
      h[this.opts.authHeaderName?.trim() || "Authorization"] = this.opts.authHeaderValue;
    }
    if (this.sessionId) h["Mcp-Session-Id"] = this.sessionId;
    return h;
  }

  private async rpc(method: string, params: Record<string, unknown>): Promise<unknown> {
    if (isUnsafeArticleUrl(this.opts.url)) {
      throw new McpError("The MCP server URL is not a permitted public address.");
    }
    const id = this.nextId++;
    let res: Response;
    try {
      res = await fetch(this.opts.url, {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
        redirect: "manual",
        signal: AbortSignal.timeout(this.opts.timeoutMs ?? DEFAULT_TIMEOUT_MS),
      });
    } catch {
      throw new McpError(`Could not reach the MCP server (timed out or refused) on ${method}.`);
    }

    const sid = res.headers.get("mcp-session-id");
    if (sid) this.sessionId = sid;

    if (res.status >= 300 && res.status < 400) {
      throw new McpError("MCP server redirects are not allowed.");
    }

    if (!res.ok) {
      throw new McpError(`MCP server returned HTTP ${res.status} for ${method}.`);
    }

    const parsed = await this.readBody(res);
    if (parsed.error) {
      throw new McpError(`MCP ${method} error: ${parsed.error.message}`);
    }
    return parsed.result;
  }

  /** Streamable HTTP replies as JSON or as an SSE stream — handle both. */
  private async readBody(res: Response): Promise<JsonRpcResponse> {
    const contentType = res.headers.get("content-type") ?? "";
    const raw = (await res.text()).slice(0, MAX_RESPONSE_BYTES);

    if (contentType.includes("text/event-stream")) {
      for (const line of raw.split(/\r?\n/)) {
        if (!line.startsWith("data:")) continue;
        try {
          const obj = JSON.parse(line.slice(5).trim()) as JsonRpcResponse;
          if (obj && (obj.result !== undefined || obj.error)) return obj;
        } catch {
          /* keep scanning */
        }
      }
      throw new McpError("MCP server sent no parseable response event.");
    }

    try {
      return JSON.parse(raw) as JsonRpcResponse;
    } catch {
      throw new McpError("MCP server sent a non-JSON response.");
    }
  }

  private async notify(method: string): Promise<void> {
    try {
      await fetch(this.opts.url, {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify({ jsonrpc: "2.0", method, params: {} }),
        redirect: "manual",
        signal: AbortSignal.timeout(5_000),
      });
    } catch {
      /* notifications are best-effort */
    }
  }

  async initialize(): Promise<McpServerInfo> {
    const result = (await this.rpc("initialize", {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: { name: "Intellescope", version: "1.0" },
    })) as { serverInfo?: McpServerInfo } | null;
    void this.notify("notifications/initialized");
    return result?.serverInfo ?? {};
  }

  async listTools(): Promise<McpToolDef[]> {
    const result = (await this.rpc("tools/list", {})) as { tools?: unknown[] } | null;
    const tools = Array.isArray(result?.tools) ? result!.tools : [];
    return tools
      .map((t): McpToolDef | null => {
        if (!t || typeof t !== "object") return null;
        const row = t as { name?: unknown; description?: unknown; inputSchema?: unknown };
        if (typeof row.name !== "string" || !row.name) return null;
        return {
          name: row.name,
          description: typeof row.description === "string" ? row.description : undefined,
          inputSchema:
            row.inputSchema && typeof row.inputSchema === "object"
              ? (row.inputSchema as Record<string, unknown>)
              : undefined,
        };
      })
      .filter((t): t is McpToolDef => t !== null);
  }

  async callTool(name: string, args: Record<string, unknown>): Promise<McpToolResult> {
    const result = (await this.rpc("tools/call", { name, arguments: args })) as {
      content?: unknown;
      isError?: unknown;
    } | null;
    return {
      content: Array.isArray(result?.content)
        ? (result!.content as McpToolResult["content"])
        : [],
      isError: Boolean(result?.isError),
    };
  }
}

/** Initialize + list tools in one shot — used by connection tests and discovery. */
export async function connectMcpServer(opts: McpClientOptions): Promise<McpConnection> {
  const client = new McpClient(opts);
  const serverInfo = await client.initialize();
  const tools = await client.listTools();
  return { serverInfo, tools };
}
