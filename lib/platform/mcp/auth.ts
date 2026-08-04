import { authenticateApiRequest, requireApiPermission } from "@/lib/api/authenticate";
import { apiForbidden, apiTooManyRequests } from "@/lib/api/errors";
import { getIdeTenantContext } from "@/lib/ide/usage";
import { platformProtectedResourceMetadataUrl } from "@/lib/platform/oauth/config";
import type { ApiAuthContext } from "@/lib/api/types";
import { NextResponse } from "next/server";

/**
 * The authenticated agent behind a Platform MCP call.
 *
 * `auth` is the full API principal (tenant, user, RBAC scopes) — reads pass
 * `auth.tenantId` straight to the tenant-filtered repositories, and writes stamp
 * `auth.userId` as the audit actor. `actorKind: "service_principal"` marks every
 * write as agent-initiated so it is distinguishable from a human disposition in
 * both the audit log and the calibration label source.
 */
export type PlatformMcpActor = {
  auth: ApiAuthContext;
  tenantId: string;
  userId: string;
};

export type PlatformApiAuth =
  | { kind: "ok"; actor: PlatformMcpActor }
  | { kind: "response"; response: NextResponse };

const PLATFORM_MCP_AUTH_REALM = 'Bearer realm="Platform MCP", error="invalid_token"';

/**
 * 401 for the Platform MCP endpoint. When a `resourceMetadataUrl` is supplied,
 * the WWW-Authenticate challenge advertises it per RFC 9728 / MCP 2025-06-18, so
 * OAuth-capable clients (Claude Desktop, claude.ai) discover the platform
 * authorization server and can run the enterprise consent flow.
 */
export function platformMcpUnauthorized(
  message = "Authorization required. Create an MCP token in Profile → Integrations → MCP, then send Authorization: Bearer <token>.",
  resourceMetadataUrl?: string
): NextResponse {
  const response = NextResponse.json(
    { error: { code: "unauthorized", message } },
    { status: 401 }
  );
  const challenge = resourceMetadataUrl
    ? `${PLATFORM_MCP_AUTH_REALM}, resource_metadata="${resourceMetadataUrl}"`
    : PLATFORM_MCP_AUTH_REALM;
  response.headers.set("WWW-Authenticate", challenge);
  return response;
}

/**
 * Bearer personal API token auth, restricted to verified ENTERPRISE platform
 * tenants (productKind === "enterprise"). This is the separate access path from
 * the Lookup MCP — a Lookup (analyst_ide) token is rejected here, and vice
 * versa, so the two products never cross.
 *
 * The `readFloor` action is enforced up front: an agent that can't even read
 * indicators has no business reaching the tool dispatcher. Per-tool permission
 * (case.read, disposition.read, disposition.update) is re-checked at call time.
 */
export async function authenticatePlatformApiRequest(
  request: Request,
  readFloor: Parameters<typeof requireApiPermission>[1] = "indicator.read"
): Promise<PlatformApiAuth> {
  const resourceMetadataUrl = platformProtectedResourceMetadataUrl(request);

  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return {
      kind: "response",
      response: platformMcpUnauthorized(undefined, resourceMetadataUrl),
    };
  }

  const result = await authenticateApiRequest(request);
  if (result.kind === "rate_limited") {
    return { kind: "response", response: apiTooManyRequests() };
  }
  if (result.kind !== "ok") {
    return {
      kind: "response",
      response: platformMcpUnauthorized(
        "Invalid or revoked token. Authorize a new token from your platform account.",
        resourceMetadataUrl
      ),
    };
  }

  // Surface split: the MCP endpoint accepts only MCP-scoped credentials. A
  // REST API token (keyKind "api") is rejected here so the two token kinds
  // never cross. OAuth access tokens resolve as "mcp" and pass.
  if (result.auth.keyKind === "api") {
    return {
      kind: "response",
      response: platformMcpUnauthorized(
        "This is a REST API token. Create an MCP token (Integrations → MCP) to connect an agent to the Platform MCP.",
        resourceMetadataUrl
      ),
    };
  }

  const ctx = await getIdeTenantContext(result.auth.userId);
  if (!ctx || ctx.productKind !== "enterprise") {
    return {
      kind: "response",
      response: platformMcpUnauthorized(
        "Enterprise platform account required. The Platform MCP is separate from the Lookup MCP — use a token minted from your platform workspace.",
        resourceMetadataUrl
      ),
    };
  }
  // Defense in depth: the token's tenant must match the account's tenant.
  if (ctx.tenantId !== result.auth.tenantId) {
    return {
      kind: "response",
      response: platformMcpUnauthorized(undefined, resourceMetadataUrl),
    };
  }
  if (!requireApiPermission(result.auth, readFloor)) {
    return {
      kind: "response",
      response: apiForbidden(
        "This token lacks read access to the platform inventory."
      ),
    };
  }

  return {
    kind: "ok",
    actor: {
      auth: result.auth,
      tenantId: result.auth.tenantId,
      userId: result.auth.userId,
    },
  };
}
