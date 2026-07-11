"use server";

import { requireIdeSession } from "@/lib/ide/require-session";
import { connectMcpServer } from "@/lib/server/mcp/client";
import { isUnsafeArticleUrl } from "@/lib/agent/article-link";
import {
  createMcpServer,
  deleteMcpServer,
  listMcpServers,
  setMcpServerEnabled,
  type McpServerRecord,
} from "@/lib/ide/mcp-server-repository";

export interface McpConnectionTest {
  ok: boolean;
  serverName?: string;
  tools?: Array<{ name: string; description?: string }>;
  error?: string;
}

function normalizeAuth(input: {
  authHeaderName?: string;
  authHeaderValue?: string;
}): { authHeaderName?: string; authHeaderValue?: string } {
  const value = input.authHeaderValue?.trim();
  if (!value) return {};
  return { authHeaderName: input.authHeaderName?.trim() || "Authorization", authHeaderValue: value };
}

/** Probe a server (initialize + tools/list) without saving it. */
export async function ideTestMcpConnectionAction(input: {
  url: string;
  authHeaderName?: string;
  authHeaderValue?: string;
}): Promise<McpConnectionTest> {
  await requireIdeSession();
  const url = input.url.trim();
  if (isUnsafeArticleUrl(url)) {
    return { ok: false, error: "Enter a public https URL for the MCP server." };
  }
  try {
    const conn = await connectMcpServer({ url, ...normalizeAuth(input) });
    return {
      ok: true,
      serverName: conn.serverInfo.name,
      tools: conn.tools.map((t) => ({
        name: t.name,
        ...(t.description ? { description: t.description } : {}),
      })),
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Connection failed." };
  }
}

export async function ideRegisterMcpServerAction(input: {
  name: string;
  url: string;
  authHeaderName?: string;
  authHeaderValue?: string;
}): Promise<{ ok: boolean; server?: McpServerRecord; error?: string }> {
  const { session, ctx } = await requireIdeSession();
  const url = input.url.trim();
  const name = input.name.trim();
  if (!name) return { ok: false, error: "Give the server a name." };
  if (isUnsafeArticleUrl(url)) return { ok: false, error: "Enter a public https URL for the MCP server." };

  const auth = normalizeAuth(input);
  try {
    // Verify it works before persisting so we never store a dead server.
    const conn = await connectMcpServer({ url, ...auth });
    const server = await createMcpServer({
      tenantId: ctx.tenantId,
      userId: session.userId,
      name,
      url,
      authHeaderName: auth.authHeaderName ?? null,
      authHeaderValue: auth.authHeaderValue ?? null,
      tools: conn.tools,
    });
    return { ok: true, server };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Could not connect to the server." };
  }
}

export async function ideListMcpServersAction(): Promise<McpServerRecord[]> {
  const { session, ctx } = await requireIdeSession();
  return listMcpServers(ctx.tenantId, session.userId);
}

export async function ideDeleteMcpServerAction(id: string): Promise<{ ok: true }> {
  const { session, ctx } = await requireIdeSession();
  await deleteMcpServer(ctx.tenantId, session.userId, id);
  return { ok: true };
}

export async function ideSetMcpServerEnabledAction(
  id: string,
  enabled: boolean
): Promise<{ ok: true }> {
  const { session, ctx } = await requireIdeSession();
  await setMcpServerEnabled(ctx.tenantId, session.userId, id, enabled);
  return { ok: true };
}
