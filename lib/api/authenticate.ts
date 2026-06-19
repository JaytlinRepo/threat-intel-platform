import { canUser, type Action } from "@/lib/rbac";
import { isPersistenceEnabled } from "@/lib/persistence/config";
import {
  findActiveApiKeyByHash,
  touchApiKeyUsage,
} from "@/lib/persistence/repositories/personal-api-keys";
import { toUser } from "@/lib/persistence/mappers";
import { prisma } from "@/lib/db/client";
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

  const userRow = await prisma.user.findFirst({
    where: { id: row.userId, tenantId: row.tenantId },
  });
  if (!userRow) return null;

  const user = toUser(userRow);

  const ip =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();

  await touchApiKeyUsage(row.id, ip);

  return {
    tenantId: row.tenantId,
    userId: row.userId,
    role: user.role,
    keyId: row.id,
    canRead: user.canRead !== false,
    canEdit: user.canEdit !== false,
    canSubmitIndicators: user.canSubmitIndicators === true,
  };
}

export function requireApiPermission(
  auth: ApiAuthContext,
  action: Action
): boolean {
  return canUser(
    {
      id: auth.userId,
      fullName: "",
      email: "",
      role: auth.role,
      team: "",
      canRead: auth.canRead,
      canEdit: auth.canEdit,
      canSubmitIndicators: auth.canSubmitIndicators,
    },
    action
  );
}
