/**
 * Streamable-HTTP MCP JSON-RPC handler for the Platform MCP.
 * Separate from the Lookup MCP: enterprise-gated, tenant-scoped reads plus the
 * single disposition write. Mirrors the Lookup dispatcher shape so the same
 * transport/session handling applies.
 */

import { randomUUID } from "crypto";
import type { PlatformMcpActor } from "./auth";
import {
  PLATFORM_MCP_PROTOCOL_VERSION,
  PLATFORM_MCP_SERVER_INFO,
  PLATFORM_MCP_TOOLS,
  callPlatformMcpTool,
} from "./tools";

type JsonRpcId = string | number | null;

type JsonRpcRequest = {
  jsonrpc?: string;
  id?: JsonRpcId;
  method?: string;
  params?: Record<string, unknown>;
};

export type PlatformMcpHandleResult =
  | { kind: "json"; status: number; body: unknown; sessionId?: string }
  | { kind: "empty"; status: number; sessionId?: string };

function rpcResult(id: JsonRpcId | undefined, result: unknown) {
  return { jsonrpc: "2.0", id: id ?? null, result };
}

function rpcError(id: JsonRpcId | undefined, code: number, message: string) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
}

export async function handlePlatformMcpJsonRpc(
  actor: PlatformMcpActor,
  body: unknown,
  existingSessionId: string | null
): Promise<PlatformMcpHandleResult> {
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
  actor: PlatformMcpActor,
  raw: unknown,
  sessionId: string
): Promise<PlatformMcpHandleResult> {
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
        protocolVersion: PLATFORM_MCP_PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: PLATFORM_MCP_SERVER_INFO,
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
        body: rpcResult(id, { tools: PLATFORM_MCP_TOOLS }),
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
      const toolResult = await callPlatformMcpTool(actor, name, params.arguments);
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
