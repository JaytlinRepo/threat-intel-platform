import { can } from "@/lib/rbac";
import { isPersistenceEnabled } from "@/lib/persistence/config";
import {
  findActiveApiKeyByHash,
  touchApiKeyUsage,
} from "@/lib/persistence/repositories/personal-api-keys";
import { prisma } from "@/lib/db/client";
import type { Role } from "@/lib/types";
import { hashApiKeySecret, isPersonalApiKeySecret } from "./api-key-crypto";
import type { ApiAuthContext } from "./types";

function parseBearerToken(header: string | null): string | null {
  if (!header?.startsWith("Bearer ")) return null;
  const token = header.slice("Bearer ".length).trim();
  return token || null;
}

export async function authenticateApiRequest(
  request: Request
): Promise<ApiAuthContext | null> {
  if (!isPersistenceEnabled()) return null;

  const token = parseBearerToken(request.headers.get("authorization"));
  if (!token || !isPersonalApiKeySecret(token)) return null;

  const row = await findActiveApiKeyByHash(hashApiKeySecret(token));
  if (!row) return null;

  if (row.expiresAt && row.expiresAt.getTime() <= Date.now()) return null;

  const user = await prisma.user.findFirst({
    where: { id: row.userId, tenantId: row.tenantId },
    select: { role: true },
  });
  if (!user) return null;

  const ip =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();

  await touchApiKeyUsage(row.id, ip);

  return {
    tenantId: row.tenantId,
    userId: row.userId,
    role: user.role as Role,
    keyId: row.id,
  };
}

export function requireApiPermission(
  auth: ApiAuthContext,
  action: Parameters<typeof can>[1]
): boolean {
  return can(auth.role, action);
}
