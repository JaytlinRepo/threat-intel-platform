// Server-only persistence for user-registered MCP servers. Auth header values
// are encrypted at rest; all reads/writes scope to tenantId + userId.

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { isFeedLibrarySentinelUrl } from "@/lib/ide/feed-library-repository";
import { isSkillsSentinelUrl } from "@/lib/ide/skill-repository";
import { decryptSecret, encryptSecret, secretsEncryptionEnabled } from "@/lib/secrets/crypto";
import type { McpToolDef } from "@/lib/server/mcp/types";

export const MAX_MCP_SERVERS_PER_USER = 5;

export interface McpServerRecord {
  id: string;
  name: string;
  url: string;
  authHeaderName: string | null;
  enabled: boolean;
  tools: Array<{ name: string; description?: string }>;
  lastError: string | null;
  createdAt: string;
}

/** Public shape — never leaks the auth ciphertext/value. */
function toRecord(row: {
  id: string;
  name: string;
  url: string;
  authHeaderName: string | null;
  enabled: boolean;
  toolsJson: unknown;
  lastError: string | null;
  createdAt: Date;
}): McpServerRecord {
  return {
    id: row.id,
    name: row.name,
    url: row.url,
    authHeaderName: row.authHeaderName,
    enabled: row.enabled,
    tools: Array.isArray(row.toolsJson)
      ? (row.toolsJson as Array<{ name: string; description?: string }>)
      : [],
    lastError: row.lastError,
    createdAt: row.createdAt.toISOString(),
  };
}

interface StoredTool {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
}

function serializeTools(tools: McpToolDef[]): StoredTool[] {
  return tools.slice(0, 60).map((t) => ({
    name: t.name,
    ...(t.description ? { description: t.description.slice(0, 300) } : {}),
    ...(t.inputSchema ? { inputSchema: t.inputSchema } : {}),
  }));
}

export async function listMcpServers(
  tenantId: string,
  userId: string
): Promise<McpServerRecord[]> {
  const rows = await prisma.lookupMcpServer.findMany({
    where: { tenantId, userId },
    orderBy: { createdAt: "desc" },
  });
  return rows.filter((row) => !isFeedLibrarySentinelUrl(row.url) && !isSkillsSentinelUrl(row.url)).map(toRecord);
}

export async function createMcpServer(input: {
  tenantId: string;
  userId: string;
  name: string;
  url: string;
  authHeaderName?: string | null;
  authHeaderValue?: string | null;
  tools: McpToolDef[];
}): Promise<McpServerRecord> {
  const rows = await prisma.lookupMcpServer.findMany({
    where: { tenantId: input.tenantId, userId: input.userId },
    select: { url: true },
  });
  const count = rows.filter((row) => !isFeedLibrarySentinelUrl(row.url) && !isSkillsSentinelUrl(row.url)).length;
  if (count >= MAX_MCP_SERVERS_PER_USER) {
    throw new Error(`You can connect up to ${MAX_MCP_SERVERS_PER_USER} MCP servers.`);
  }

  const authCiphertext =
    input.authHeaderValue && secretsEncryptionEnabled()
      ? encryptSecret(input.authHeaderValue)
      : null;

  const row = await prisma.lookupMcpServer.create({
    data: {
      tenantId: input.tenantId,
      userId: input.userId,
      name: input.name.slice(0, 80),
      url: input.url,
      authHeaderName: input.authHeaderName?.slice(0, 64) || null,
      authCiphertext,
      toolsJson: serializeTools(input.tools) as unknown as Prisma.InputJsonValue,
      enabled: true,
    },
  });
  return toRecord(row);
}

export async function deleteMcpServer(
  tenantId: string,
  userId: string,
  id: string
): Promise<void> {
  await prisma.lookupMcpServer.deleteMany({ where: { id, tenantId, userId } });
}

export async function setMcpServerEnabled(
  tenantId: string,
  userId: string,
  id: string,
  enabled: boolean
): Promise<void> {
  await prisma.lookupMcpServer.updateMany({
    where: { id, tenantId, userId },
    data: { enabled },
  });
}

/** Server-side only: enabled servers with decrypted auth, for tool discovery. */
export interface McpServerConnectionConfig {
  id: string;
  name: string;
  url: string;
  authHeaderName?: string;
  authHeaderValue?: string;
  tools: StoredTool[];
}

export async function loadEnabledMcpServerConfigs(
  tenantId: string,
  userId: string
): Promise<McpServerConnectionConfig[]> {
  const rows = await prisma.lookupMcpServer.findMany({
    where: { tenantId, userId, enabled: true },
    orderBy: { createdAt: "desc" },
  });
  return rows
    .filter((row) => !isFeedLibrarySentinelUrl(row.url) && !isSkillsSentinelUrl(row.url))
    .map((row) => ({
      id: row.id,
      name: row.name,
      url: row.url,
      authHeaderName: row.authHeaderName ?? undefined,
      authHeaderValue: row.authCiphertext ? safeDecrypt(row.authCiphertext) : undefined,
      tools: Array.isArray(row.toolsJson) ? (row.toolsJson as unknown as StoredTool[]) : [],
    }));
}

function safeDecrypt(ciphertext: string): string | undefined {
  try {
    return decryptSecret(ciphertext);
  } catch {
    return undefined;
  }
}
