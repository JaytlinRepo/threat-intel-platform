/**
 * Streamable-HTTP MCP JSON-RPC handler for Lookup.
 * Compatible with the in-app McpClient (initialize / tools/list / tools/call).
 */

import { randomUUID } from "crypto";
import type { LookupActor } from "@/lib/ide/lookup-ops";
import {
  LOOKUP_MCP_PROTOCOL_VERSION,
  LOOKUP_MCP_SERVER_INFO,
  LOOKUP_MCP_TOOLS,
  callLookupMcpTool,
} from "./tools";

type JsonRpcId = string | number | null;

type JsonRpcRequest = {
  jsonrpc?: string;
  id?: JsonRpcId;
  method?: string;
  params?: Record<string, unknown>;
};

export type LookupMcpHandleResult =
  | { kind: "json"; status: number; body: unknown; sessionId?: string }
  | { kind: "empty"; status: number; sessionId?: string };

function rpcResult(id: JsonRpcId | undefined, result: unknown) {
  return { jsonrpc: "2.0", id: id ?? null, result };
}

function rpcError(id: JsonRpcId | undefined, code: number, message: string) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
}

export async function handleLookupMcpJsonRpc(
  actor: LookupActor,
  body: unknown,
  existingSessionId: string | null
): Promise<LookupMcpHandleResult> {
  const sessionId = existingSessionId?.trim() || randomUUID();

  if (Array.isArray(body)) {
    const responses = [];
    for (const item of body) {
      const handled = await handleOne(actor, item, sessionId);
      if (handled.kind === "json") responses.push(handled.body);
    }
    return { kind: "json", status: 200, body: responses, sessionId };
  }

  return handleOne(actor, body, sessionId);
}

async function handleOne(
  actor: LookupActor,
  raw: unknown,
  sessionId: string
): Promise<LookupMcpHandleResult> {
  const req = (raw && typeof raw === "object" ? raw : {}) as JsonRpcRequest;
  const method = typeof req.method === "string" ? req.method : "";
  const id = req.id;
  const isNotification = id === undefined;

  if (req.jsonrpc && req.jsonrpc !== "2.0") {
    return {
      kind: "json",
      status: 200,
      body: rpcError(id, -32600, "Invalid Request"),
      sessionId,
    };
  }

  switch (method) {
    case "initialize": {
      const result = {
        protocolVersion: LOOKUP_MCP_PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: LOOKUP_MCP_SERVER_INFO,
      };
      return { kind: "json", status: 200, body: rpcResult(id, result), sessionId };
    }
    case "notifications/initialized":
    case "initialized":
      return { kind: "empty", status: 202, sessionId };
    case "ping":
      if (isNotification) return { kind: "empty", status: 202, sessionId };
      return { kind: "json", status: 200, body: rpcResult(id, {}), sessionId };
    case "tools/list": {
      if (isNotification) return { kind: "empty", status: 202, sessionId };
      return {
        kind: "json",
        status: 200,
        body: rpcResult(id, { tools: LOOKUP_MCP_TOOLS }),
        sessionId,
      };
    }
    case "tools/call": {
      if (isNotification) return { kind: "empty", status: 202, sessionId };
      const params = req.params ?? {};
      const name = typeof params.name === "string" ? params.name : "";
      if (!name) {
        return {
          kind: "json",
          status: 200,
          body: rpcError(id, -32602, "tools/call requires params.name"),
          sessionId,
        };
      }
      const toolResult = await callLookupMcpTool(actor, name, params.arguments);
      return {
        kind: "json",
        status: 200,
        body: rpcResult(id, toolResult),
        sessionId,
      };
    }
    default:
      if (isNotification) return { kind: "empty", status: 202, sessionId };
      return {
        kind: "json",
        status: 200,
        body: rpcError(id, -32601, `Method not found: ${method || "(missing)"}`),
        sessionId,
      };
  }
}
