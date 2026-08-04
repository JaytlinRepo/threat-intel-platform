import type { Action } from "@/lib/rbac";
import { isPersistenceEnabled } from "@/lib/persistence/config";
import { authenticateApiRequest, requireApiPermission } from "./authenticate";
import { apiForbidden, apiServiceUnavailable, apiTooManyRequests, apiUnauthorized } from "./errors";
import type { ApiAuthContext } from "./types";
import { NextResponse } from "next/server";

/**
 * The REST API is the "api" surface. An MCP-scoped credential (a personal token
 * minted for MCP, or an OAuth access token from the MCP consent flow) must not
 * reach it — that separation is the whole point of the two token kinds.
 */
function wrongSurface(auth: ApiAuthContext): NextResponse | null {
  if (auth.keyKind === "mcp") {
    return apiForbidden(
      "This is an MCP token. Use a REST API token (Integrations → API) for /api/v1 endpoints."
    );
  }
  return null;
}

/** Authenticate a v1 API request; succeed when the caller has any of the given permissions. */
export async function resolveApiAuthAny(
  request: Request,
  actions: Action[]
): Promise<ApiAuthContext | NextResponse> {
  if (!isPersistenceEnabled()) {
    return apiServiceUnavailable(
      "REST API requires DATABASE_URL on the server. Configure persistence to enable programmatic access."
    );
  }

  const authResult = await authenticateApiRequest(request);
  if (authResult.kind === "rate_limited") return apiTooManyRequests();
  if (authResult.kind !== "ok") return apiUnauthorized();
  const surfaceError = wrongSurface(authResult.auth);
  if (surfaceError) return surfaceError;
  if (!actions.some((action) => requireApiPermission(authResult.auth, action))) {
    return apiForbidden();
  }
  return authResult.auth;
}

/** Authenticate a v1 API request, enforce permission, return auth or an error response. */
export async function resolveApiAuth(
  request: Request,
  action: Action
): Promise<ApiAuthContext | NextResponse> {
  if (!isPersistenceEnabled()) {
    return apiServiceUnavailable(
      "REST API requires DATABASE_URL on the server. Configure persistence to enable programmatic access."
    );
  }

  const authResult = await authenticateApiRequest(request);
  if (authResult.kind === "rate_limited") return apiTooManyRequests();
  if (authResult.kind !== "ok") return apiUnauthorized();
  const surfaceError = wrongSurface(authResult.auth);
  if (surfaceError) return surfaceError;
  if (!requireApiPermission(authResult.auth, action)) return apiForbidden();
  return authResult.auth;
}
