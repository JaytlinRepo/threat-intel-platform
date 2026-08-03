/**
 * Parsing + validation for the Platform MCP OAuth authorization request that
 * lands on the enterprise consent page. Mirrors the Lookup validator but pins
 * the scope and RFC 8707 resource indicator to the PLATFORM resource — a Lookup
 * scope or resource target is rejected here, keeping the two products' consent
 * flows from crossing.
 *
 * Client + redirect_uri validation and the client redirect builder are reused
 * from the Lookup module (they are product-agnostic).
 */
import { loadClient } from "@/lib/lookup/oauth/service";
import {
  decodeAuthorizeReq,
  buildClientRedirect,
  type AuthorizeParams,
  type AuthorizeValidation,
} from "@/lib/lookup/oauth/authorize-request";
import { PLATFORM_MCP_RESOURCE_PATH, PLATFORM_OAUTH_SCOPE } from "./config";

export { buildClientRedirect };
export type { AuthorizeParams, AuthorizeValidation };

function readParam(
  searchParams: Record<string, string | string[] | undefined>,
  key: string
): string | null {
  const v = searchParams[key];
  if (Array.isArray(v)) return v[0] ?? null;
  return v ?? null;
}

/**
 * Pull the authorization params from either the base64url `req` pack (restored
 * after a login round-trip) or the raw query. Unlike the Lookup extractor, an
 * absent `scope` defaults to empty (not the Lookup scope) so the platform
 * validator normalizes it to the platform scope instead of rejecting it.
 */
export function extractPlatformAuthorizeParams(
  searchParams: Record<string, string | string[] | undefined>
): AuthorizeParams {
  const packed = readParam(searchParams, "req");
  const source = packed
    ? (() => {
        const p = decodeAuthorizeReq(packed);
        const obj: Record<string, string> = {};
        for (const [k, v] of p) obj[k] = v;
        return obj;
      })()
    : searchParams;

  return {
    responseType: readParam(source, "response_type") ?? "",
    clientId: readParam(source, "client_id") ?? "",
    redirectUri: readParam(source, "redirect_uri") ?? "",
    codeChallenge: readParam(source, "code_challenge") ?? "",
    codeChallengeMethod: readParam(source, "code_challenge_method") ?? "S256",
    scope: readParam(source, "scope") ?? "",
    state: readParam(source, "state"),
    resource: readParam(source, "resource"),
  };
}

/**
 * RFC 8707 resource indicator — optional, but when present must target the
 * Platform MCP protected resource (path match; origin match when issuer pinned).
 */
export function isAllowedPlatformMcpResource(resource: string | null): boolean {
  if (!resource) return true;
  let url: URL;
  try {
    url = new URL(resource);
  } catch {
    return false;
  }
  const path = url.pathname.replace(/\/+$/, "") || "/";
  if (path !== PLATFORM_MCP_RESOURCE_PATH) return false;

  const pinned =
    process.env.OAUTH_ISSUER_URL?.trim() || process.env.NEXTAUTH_URL?.trim();
  if (!pinned) return true;
  try {
    const issuer = new URL(pinned.replace(/\/+$/, ""));
    return url.origin === issuer.origin;
  } catch {
    return true;
  }
}

/**
 * Validate the authorization request against the registered client. Client +
 * redirect_uri are validated first (fatal if bad); other errors redirect back
 * to the client per RFC 6749 §4.1.2.1. On success the scope is normalized to the
 * single platform scope.
 */
export async function validatePlatformAuthorizeRequest(
  params: AuthorizeParams
): Promise<AuthorizeValidation> {
  if (!params.clientId) return { kind: "fatal", message: "Missing client_id" };

  const client = await loadClient(params.clientId);
  if (!client) return { kind: "fatal", message: "Unknown client" };

  if (!params.redirectUri || !client.redirectUris.includes(params.redirectUri)) {
    return { kind: "fatal", message: "Unregistered redirect_uri" };
  }

  if (params.responseType !== "code") {
    return {
      kind: "redirect_error",
      redirectUri: params.redirectUri,
      error: "unsupported_response_type",
      state: params.state,
    };
  }
  if (!params.codeChallenge || params.codeChallengeMethod !== "S256") {
    return {
      kind: "redirect_error",
      redirectUri: params.redirectUri,
      error: "invalid_request",
      state: params.state,
    };
  }
  // Accept an explicit platform scope or none (defaulted below); reject any
  // other scope token so a Lookup-scoped request cannot mint a platform token.
  if (
    params.scope &&
    params.scope.split(/\s+/).some((s) => s && s !== PLATFORM_OAUTH_SCOPE)
  ) {
    return {
      kind: "redirect_error",
      redirectUri: params.redirectUri,
      error: "invalid_scope",
      state: params.state,
    };
  }
  if (!isAllowedPlatformMcpResource(params.resource)) {
    return {
      kind: "redirect_error",
      redirectUri: params.redirectUri,
      error: "invalid_target",
      state: params.state,
    };
  }

  return {
    kind: "ok",
    params: { ...params, scope: PLATFORM_OAUTH_SCOPE },
    clientName: client.clientName,
  };
}
