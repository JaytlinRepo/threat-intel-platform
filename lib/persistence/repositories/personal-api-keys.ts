import { getDb, runInTransaction } from "@/lib/db/transaction-context";
import type { PersonalApiKey } from "@/lib/types";

export async function findActiveApiKeyByHash(secretHash: string) {
  return getDb().personalApiKey.findFirst({
    where: { secretHash, status: "active" },
  });
}

export async function touchApiKeyUsage(id: string, ip?: string): Promise<void> {
  await getDb().personalApiKey.update({
    where: { id },
    data: {
      lastUsedAt: new Date(),
      ...(ip ? { lastUsedIp: ip } : {}),
    },
  });
}

export async function createPersonalApiKeyRow(input: {
  tenantId: string;
  userId: string;
  id: string;
  name: string;
  prefix: string;
  secretHash: string;
  kind: PersonalApiKey["kind"];
}): Promise<PersonalApiKey> {
  const row = await getDb().personalApiKey.create({
    data: {
      id: input.id,
      tenantId: input.tenantId,
      userId: input.userId,
      name: input.name,
      prefix: input.prefix,
      secretHash: input.secretHash,
      kind: input.kind,
      status: "active",
    },
  });
  return toPersonalApiKey(row);
}

export async function revokePersonalApiKeyRow(
  tenantId: string,
  userId: string,
  id: string
): Promise<boolean> {
  const row = await getDb().personalApiKey.findFirst({
    where: { id, tenantId, userId, status: "active" },
  });
  if (!row) return false;
  await getDb().personalApiKey.update({
    where: { id },
    data: { status: "revoked" },
  });
  return true;
}

export async function listPersonalApiKeysForUser(
  tenantId: string,
  userId: string
): Promise<PersonalApiKey[]> {
  const rows = await getDb().personalApiKey.findMany({
    where: { tenantId, userId },
    orderBy: { createdAt: "desc" },
  });
  return rows.map(toPersonalApiKey);
}

function toPersonalApiKey(row: {
  id: string;
  userId: string;
  name: string;
  prefix: string;
  kind: string;
  status: string;
  createdAt: Date;
  expiresAt: Date | null;
  lastUsedAt: Date | null;
  lastUsedIp: string | null;
}): PersonalApiKey {
  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    prefix: row.prefix,
    kind: row.kind === "mcp" ? "mcp" : "api",
    status: row.status as PersonalApiKey["status"],
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt?.toISOString(),
    lastUsedAt: row.lastUsedAt?.toISOString(),
    lastUsedIp: row.lastUsedIp ?? undefined,
  };
}
