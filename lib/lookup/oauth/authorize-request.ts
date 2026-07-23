/**
 * Parsing + validation for the OAuth authorization request that lands on the
 * consent page. Handles both the raw query (authenticated first hit) and the
 * base64url-packed `req` param (restored after a login round-trip).
 */
import { loadClient } from "./service";
import { LOOKUP_MCP_RESOURCE_PATH, LOOKUP_OAUTH_SCOPE } from "./config";

export interface AuthorizeParams {
  responseType: string;
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  codeChallengeMethod: string;
  scope: string;
  state: string | null;
  resource: string | null;
}

/** Decode the base64url `req` pack produced by middleware into query params. */
export function decodeAuthorizeReq(req: string): URLSearchParams {
  const b64 = req.replace(/-/g, "+").replace(/_/g, "/");
  const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = Buffer.from(padded, "base64").toString("utf8");
  return new URLSearchParams(raw);
}

function readParam(
  searchParams: Record<string, string | string[] | undefined>,
  key: string
): string | null {
  const v = searchParams[key];
  if (Array.isArray(v)) return v[0] ?? null;
  return v ?? null;
}

/** Pull the authorization params from either `req` or the raw query. */
export function extractAuthorizeParams(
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
    scope: readParam(source, "scope") ?? LOOKUP_OAUTH_SCOPE,
    state: readParam(source, "state"),
    resource: readParam(source, "resource"),
  };
}

/**
 * RFC 8707 resource indicator — optional, but when present must target the
 * Lookup MCP protected resource (path match; origin match when issuer is pinned).
 */
export function isAllowedLookupMcpResource(resource: string | null): boolean {
  if (!resource) return true;
  let url: URL;
  try {
    url = new URL(resource);
  } catch {
    return false;
  }
  const path = url.pathname.replace(/\/+$/, "") || "/";
  if (path !== LOOKUP_MCP_RESOURCE_PATH) return false;

  const pinned = process.env.OAUTH_ISSUER_URL?.trim() || process.env.NEXTAUTH_URL?.trim();
  if (!pinned) return true;
  try {
    const issuer = new URL(pinned.replace(/\/+$/, ""));
    return url.origin === issuer.origin;
  } catch {
    return true;
  }
}

export type AuthorizeValidation =
  | { kind: "ok"; params: AuthorizeParams; clientName: string | null }
  // redirect_uri is registered → OAuth errors go back to the client.
  | { kind: "redirect_error"; redirectUri: string; error: string; state: string | null }
  // redirect_uri/client invalid → must render an error page, never redirect.
  | { kind: "fatal"; message: string };

/**
 * Validate the authorization request against the registered client. Client +
 * redirect_uri are validated first (fatal if bad); other errors redirect back
 * to the client per RFC 6749 §4.1.2.1.
 */
export async function validateAuthorizeRequest(
  params: AuthorizeParams
): Promise<AuthorizeValidation> {
  if (!params.clientId) return { kind: "fatal", message: "Missing client_id" };

  const client = await loadClient(params.clientId);
  if (!client) return { kind: "fatal", message: "Unknown client" };

  if (!params.redirectUri || !client.redirectUris.includes(params.redirectUri)) {
    return { kind: "fatal", message: "Unregistered redirect_uri" };
  }

  // From here, errors can be reported back to the (validated) redirect_uri.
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
  if (params.scope && params.scope.split(/\s+/).some((s) => s !== LOOKUP_OAUTH_SCOPE)) {
    return {
      kind: "redirect_error",
      redirectUri: params.redirectUri,
      error: "invalid_scope",
      state: params.state,
    };
  }
  if (!isAllowedLookupMcpResource(params.resource)) {
    return {
      kind: "redirect_error",
      redirectUri: params.redirectUri,
      error: "invalid_target",
      state: params.state,
    };
  }

  return {
    kind: "ok",
    params: { ...params, scope: LOOKUP_OAUTH_SCOPE },
    clientName: client.clientName,
  };
}

/** Build the client redirect URL carrying a code or an error, preserving state. */
export function buildClientRedirect(
  redirectUri: string,
  data: { code?: string; error?: string; state?: string | null }
): string {
  const url = new URL(redirectUri);
  if (data.code) url.searchParams.set("code", data.code);
  if (data.error) url.searchParams.set("error", data.error);
  if (data.state) url.searchParams.set("state", data.state);
  return url.toString();
}
