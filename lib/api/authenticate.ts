import { canUser, type Action } from "@/lib/rbac";
import { isPersistenceEnabled } from "@/lib/persistence/config";
import {
  findActiveApiKeyByHash,
  touchApiKeyUsage,
} from "@/lib/persistence/repositories/personal-api-keys";
import { toUser } from "@/lib/persistence/mappers";
import { getDb } from "@/lib/db/transaction-context";
import {
  withAuthApiKeyHashContext,
  withTenantContext,
} from "@/lib/db/tenant-context";
import { hashApiKeySecret, isPersonalApiKeySecret } from "./api-key-crypto";
import { checkApiRateLimit } from "./rate-limit";
import type { ApiAuthContext } from "./types";

export type ApiAuthResult =
  | { kind: "ok"; auth: ApiAuthContext }
  | { kind: "unauthorized" }
  | { kind: "rate_limited" };

function parseBearerToken(header: string | null): string | null {
  if (!header?.startsWith("Bearer ")) return null;
  const token = header.slice("Bearer ".length).trim();
  return token || null;
}

export async function authenticateApiRequest(
  request: Request
): Promise<ApiAuthResult> {
  if (!isPersistenceEnabled()) return { kind: "unauthorized" };

  const token = parseBearerToken(request.headers.get("authorization"));
  if (!token || !isPersonalApiKeySecret(token)) return { kind: "unauthorized" };

  const secretHash = hashApiKeySecret(token);

  return withAuthApiKeyHashContext(secretHash, async () => {
    const row = await findActiveApiKeyByHash(secretHash);
    if (!row) return { kind: "unauthorized" as const };

    if (row.expiresAt && row.expiresAt.getTime() <= Date.now()) {
      return { kind: "unauthorized" as const };
    }

    if (!checkApiRateLimit(row.id)) return { kind: "rate_limited" as const };

    return withTenantContext(row.tenantId, async () => {
      const userRow = await getDb().user.findFirst({
        where: { id: row.userId, tenantId: row.tenantId },
      });
      if (!userRow) return { kind: "unauthorized" as const };

      const user = toUser(userRow);

      const ip =
        request.headers.get("cf-connecting-ip") ??
        request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();

      await touchApiKeyUsage(row.id, ip);

      return {
        kind: "ok" as const,
        auth: {
          tenantId: row.tenantId,
          userId: row.userId,
          role: user.role,
          keyId: row.id,
          canRead: user.canRead !== false,
          canEdit: user.canEdit !== false,
          canSubmitIndicators: user.canSubmitIndicators === true,
        },
      };
    });
  });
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
