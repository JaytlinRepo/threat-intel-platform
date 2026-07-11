"use server";

import { requireIdeSession } from "@/lib/ide/require-session";
import { connectMcpServer } from "@/lib/server/mcp/client";
import {
  RESEARCH_CONNECTORS,
  findResearchConnector,
  type ResearchConnectorView,
} from "@/lib/agent/connectors/catalog";
import {
  createMcpServer,
  deleteMcpServer,
  listMcpServers,
} from "@/lib/ide/mcp-server-repository";

/** Catalog + which the current user has connected (matched by vetted URL). */
export async function ideListResearchConnectorsAction(): Promise<ResearchConnectorView[]> {
  const { session, ctx } = await requireIdeSession();
  const servers = await listMcpServers(ctx.tenantId, session.userId);
  const connectedUrls = new Set(servers.map((s) => s.url));
  return RESEARCH_CONNECTORS.map((c) => ({
    id: c.id,
    name: c.name,
    description: c.description,
    category: c.category,
    connected: connectedUrls.has(c.url),
  }));
}

/** One-click connect — provisions the owner-vetted server for this user. */
export async function ideConnectResearchConnectorAction(
  connectorId: string
): Promise<{ ok: boolean; error?: string }> {
  const { session, ctx } = await requireIdeSession();
  const connector = findResearchConnector(connectorId);
  if (!connector) return { ok: false, error: "Unknown connector." };

  const servers = await listMcpServers(ctx.tenantId, session.userId);
  if (servers.some((s) => s.url === connector.url)) return { ok: true };

  const authHeaderValue = connector.authSecretEnv
    ? process.env[connector.authSecretEnv]?.trim() || undefined
    : undefined;

  try {
    const conn = await connectMcpServer({
      url: connector.url,
      authHeaderName: connector.authHeaderName,
      authHeaderValue,
    });
    await createMcpServer({
      tenantId: ctx.tenantId,
      userId: session.userId,
      name: connector.name,
      url: connector.url,
      authHeaderName: connector.authHeaderName ?? null,
      authHeaderValue: authHeaderValue ?? null,
      tools: conn.tools,
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Could not connect." };
  }
}

export async function ideDisconnectResearchConnectorAction(
  connectorId: string
): Promise<{ ok: true }> {
  const { session, ctx } = await requireIdeSession();
  const connector = findResearchConnector(connectorId);
  if (!connector) return { ok: true };

  const servers = await listMcpServers(ctx.tenantId, session.userId);
  const match = servers.find((s) => s.url === connector.url);
  if (match) await deleteMcpServer(ctx.tenantId, session.userId, match.id);
  return { ok: true };
}
