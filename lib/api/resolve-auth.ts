import type { Action } from "@/lib/rbac";
import { isPersistenceEnabled } from "@/lib/persistence/config";
import { authenticateApiRequest, requireApiPermission } from "./authenticate";
import { apiForbidden, apiServiceUnavailable, apiTooManyRequests, apiUnauthorized } from "./errors";
import type { ApiAuthContext } from "./types";
import { NextResponse } from "next/server";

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
  if (!requireApiPermission(authResult.auth, action)) return apiForbidden();
  return authResult.auth;
}
