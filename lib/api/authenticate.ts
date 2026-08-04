import { canUser, type Action } from "@/lib/rbac";
import { apiUserFromAuth } from "./types";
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
import {
  apiKeyLookupHashes,
  isOAuthAccessToken,
  isPersonalApiKeySecret,
} from "./api-key-crypto";
import { authenticateOAuthAccessToken } from "@/lib/lookup/oauth/service";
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
  if (!token) return { kind: "unauthorized" };

  // OAuth access tokens (`lat_…`) resolve to the same {tenantId, userId} and
  // flow through the identical user/permission path, so every downstream
  // plan/quota check applies unchanged — OAuth only proves the account.
  if (isOAuthAccessToken(token)) {
    return authenticateWithOAuthToken(request, token);
  }

  if (!isPersonalApiKeySecret(token)) return { kind: "unauthorized" };

  const lookupHashes = apiKeyLookupHashes(token);

  for (const secretHash of lookupHashes) {
    const result = await authenticateWithHash(request, secretHash);
    if (result.kind === "ok" || result.kind === "rate_limited") return result;
  }

  return { kind: "unauthorized" };
}

async function authenticateWithOAuthToken(
  request: Request,
  token: string
): Promise<ApiAuthResult> {
  const identity = await authenticateOAuthAccessToken(token);
  if (!identity) return { kind: "unauthorized" };

  if (!checkApiRateLimit(`oauth:${identity.tenantId}:${identity.userId}`)) {
    return { kind: "rate_limited" };
  }

  return withTenantContext(identity.tenantId, async () => {
    const userRow = await getDb().user.findFirst({
      where: { id: identity.userId, tenantId: identity.tenantId },
    });
    if (!userRow) return { kind: "unauthorized" as const };

    const user = toUser(userRow);

    return {
      kind: "ok" as const,
      auth: {
        tenantId: identity.tenantId,
        userId: identity.userId,
        role: user.role,
        keyId: `oauth:${identity.clientId}`,
        canRead: user.canRead !== false,
        canEdit: user.canEdit !== false,
        canSubmitIndicators: user.canSubmitIndicators === true,
        qualityScore: user.qualityScore,
        // OAuth access tokens are minted by the MCP consent flow — MCP surface.
        keyKind: "mcp" as const,
      },
    };
  });
}

async function authenticateWithHash(
  request: Request,
  secretHash: string
): Promise<ApiAuthResult> {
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
          qualityScore: user.qualityScore,
          keyKind: row.kind === "mcp" ? ("mcp" as const) : ("api" as const),
        },
      };
    });
  });
}

export function requireApiPermission(auth: ApiAuthContext, action: Action): boolean {
  return canUser(apiUserFromAuth(auth), action);
}
