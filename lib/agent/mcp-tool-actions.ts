"use server";

import { requireIdeSession } from "@/lib/ide/require-session";
import { McpClient } from "@/lib/server/mcp/client";
import { loadEnabledMcpServerConfigs } from "@/lib/ide/mcp-server-repository";
import { mapQueryToArgs, mcpResultToClaims } from "@/lib/agent/mcp-tool-mapping";
import type { AgentWebCitation } from "@/lib/agent/types";

export interface McpToolRunResult {
  ok: boolean;
  label?: string;
  claims?: Array<{ source: string; fact: string }>;
  citations?: AgentWebCitation[];
  message?: string;
}

/**
 * Execute one tool on a user's enabled MCP server and return research claims.
 * Loads the decrypted server auth server-side; never trusts the caller's URL.
 */
export async function agentRunMcpToolAction(input: {
  serverId: string;
  toolName: string;
  query: string;
}): Promise<McpToolRunResult> {
  const { session, ctx } = await requireIdeSession();

  const servers = await loadEnabledMcpServerConfigs(ctx.tenantId, session.userId);
  const server = servers.find((s) => s.id === input.serverId);
  if (!server) return { ok: false, message: "MCP server not found or disabled." };

  const tool = server.tools.find((t) => t.name === input.toolName);
  if (!tool) return { ok: false, message: "Tool not found on this server." };

  const args = mapQueryToArgs(tool.inputSchema, input.query);
  const client = new McpClient({
    url: server.url,
    authHeaderName: server.authHeaderName,
    authHeaderValue: server.authHeaderValue,
  });

  try {
    await client.initialize();
    const result = await client.callTool(input.toolName, args);
    const mapped = mcpResultToClaims(result, server.name, input.toolName);
    if (mapped.isError) {
      return { ok: false, message: `${input.toolName} reported an error.` };
    }
    return {
      ok: true,
      label: `${server.name} · ${input.toolName}`,
      claims: mapped.claims,
    };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "MCP tool call failed." };
  }
}
