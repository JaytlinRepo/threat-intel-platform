import { authenticateApiRequest } from "@/lib/api/authenticate";
import { apiForbidden, apiTooManyRequests } from "@/lib/api/errors";
import { getIdeTenantContext } from "@/lib/ide/usage";
import { planAllowsLookupApiAccess } from "@/lib/ide/plans";
import type { LookupActor } from "@/lib/ide/lookup-ops";
import { NextResponse } from "next/server";

export type LookupApiAuth =
  | { kind: "ok"; actor: LookupActor }
  | { kind: "response"; response: NextResponse };

const LOOKUP_MCP_AUTH_REALM = 'Bearer realm="Lookup MCP", error="invalid_token"';

export function lookupMcpUnauthorized(
  message = "Sign in to Lookup, authorize API access, and send Authorization: Bearer <token>"
): NextResponse {
  const response = NextResponse.json(
    { error: { code: "unauthorized", message } },
    { status: 401 }
  );
  response.headers.set("WWW-Authenticate", LOOKUP_MCP_AUTH_REALM);
  return response;
}

/**
 * Bearer personal API token auth, restricted to verified Lookup (analyst_ide)
 * accounts on Pro or Max. Unauthenticated callers are rejected — a Lookup
 * account holder must authorize a token first.
 */
export async function authenticateLookupApiRequest(
  request: Request
): Promise<LookupApiAuth> {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return {
      kind: "response",
      response: lookupMcpUnauthorized(
        "Authorization required. Create a token in Lookup Account → Connections → API & MCP after signing in."
      ),
    };
  }

  const result = await authenticateApiRequest(request);
  if (result.kind === "unauthorized") {
    return {
      kind: "response",
      response: lookupMcpUnauthorized(
        "Invalid or revoked token. Authorize a new token from a verified Lookup account."
      ),
    };
  }
  if (result.kind === "rate_limited") {
    return { kind: "response", response: apiTooManyRequests() };
  }

  const ctx = await getIdeTenantContext(result.auth.userId);
  if (!ctx || ctx.productKind !== "analyst_ide") {
    return {
      kind: "response",
      response: lookupMcpUnauthorized(
        "Lookup account required. Sign up or sign in to Lookup, then authorize API access."
      ),
    };
  }
  if (ctx.tenantId !== result.auth.tenantId) {
    return { kind: "response", response: lookupMcpUnauthorized() };
  }
  if (!ctx.accountVerified) {
    return {
      kind: "response",
      response: lookupMcpUnauthorized(
        "Verify your email or phone before using Lookup MCP"
      ),
    };
  }
  if (!planAllowsLookupApiAccess(ctx.plan)) {
    return {
      kind: "response",
      response: apiForbidden(
        "API & MCP access requires a Pro or Max plan. Upgrade under Account → Usage, then authorize a token."
      ),
    };
  }

  return {
    kind: "ok",
    actor: { userId: result.auth.userId, tenantId: result.auth.tenantId },
  };
}
