"use server";

import { requireLookupResearchSession } from "@/lib/ide/require-session";
import { connectMcpServer } from "@/lib/server/mcp/client";
import {
  findResearchConnector,
  type ResearchConnectorView,
  RESEARCH_CONNECTORS,
} from "@/lib/agent/connectors/catalog";
import {
  createMcpServer,
  deleteMcpServer,
  listMcpServers,
} from "@/lib/ide/mcp-server-repository";
import {
  connectFeedLibrary,
  disconnectFeedLibrary,
  getFeedLibraryState,
  isFeedLibrarySentinelUrl,
} from "@/lib/ide/feed-library-repository";
import { isSkillsSentinelUrl } from "@/lib/ide/skill-repository";

/** Catalog + which the current user has connected (matched by vetted URL / feed library). */
export async function ideListResearchConnectorsAction(): Promise<ResearchConnectorView[]> {
  const { session, ctx } = await requireLookupResearchSession();
  const [servers, feedLibrary] = await Promise.all([
    listMcpServers(ctx.tenantId, session.userId),
    getFeedLibraryState(ctx.tenantId, session.userId),
  ]);
  const connectedUrls = new Set(
    servers
      .filter((s) => !isFeedLibrarySentinelUrl(s.url) && !isSkillsSentinelUrl(s.url))
      .map((s) => s.url)
  );

  return RESEARCH_CONNECTORS.map((c) => ({
    id: c.id,
    name: c.name,
    description: c.description,
    category: c.category,
    kind: c.kind,
    connected:
      c.kind === "feed_library"
        ? feedLibrary.connected
        : Boolean(c.url && connectedUrls.has(c.url)),
  }));
}

/** One-click connect — provisions the owner-vetted server (or Feed library) for this user. */
export async function ideConnectResearchConnectorAction(
  connectorId: string
): Promise<{ ok: boolean; error?: string }> {
  const { session, ctx } = await requireLookupResearchSession();
  const connector = findResearchConnector(connectorId);
  if (!connector) return { ok: false, error: "Unknown connector." };

  if (connector.kind === "feed_library") {
    await connectFeedLibrary(ctx.tenantId, session.userId);
    return { ok: true };
  }

  if (!connector.url) return { ok: false, error: "Connector is missing an endpoint." };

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
  const { session, ctx } = await requireLookupResearchSession();
  const connector = findResearchConnector(connectorId);
  if (!connector) return { ok: true };

  if (connector.kind === "feed_library") {
    await disconnectFeedLibrary(ctx.tenantId, session.userId);
    return { ok: true };
  }

  if (!connector.url) return { ok: true };

  const servers = await listMcpServers(ctx.tenantId, session.userId);
  const match = servers.find((s) => s.url === connector.url);
  if (match) await deleteMcpServer(ctx.tenantId, session.userId, match.id);
  return { ok: true };
}
