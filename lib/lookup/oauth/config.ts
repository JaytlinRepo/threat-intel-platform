/**
 * Lookup MCP OAuth 2.1 configuration — issuer resolution, canonical route
 * paths, and discovery-metadata builders (RFC 8414 authorization-server
 * metadata and RFC 9728 protected-resource metadata).
 *
 * The issuer MUST match the origin the client used to fetch the metadata, so
 * it is derived from the incoming request host by default (correct across dev,
 * prod, and white-label). An explicit OAUTH_ISSUER_URL env override wins when
 * an operator needs to pin a canonical origin.
 */

/** Single scope granting Lookup MCP tool access as the authorizing account. */
export const LOOKUP_OAUTH_SCOPE = "lookup";

/** Token lifetimes. Access is short so a leak is bounded; refresh is long and
 * rotated on every use so a stolen refresh token is detectable and revocable. */
export const OAUTH_ACCESS_TOKEN_TTL_SECONDS = 15 * 60; // 15 minutes
export const OAUTH_REFRESH_TOKEN_TTL_SECONDS = 60 * 24 * 60 * 60; // 60 days
export const OAUTH_AUTHORIZATION_CODE_TTL_SECONDS = 60; // single-use, 60s

/** MCP resource endpoint (the protected resource this AS guards). */
export const LOOKUP_MCP_RESOURCE_PATH = "/api/lookup/mcp";

/** RFC 9728 protected-resource metadata document. */
export const OAUTH_PROTECTED_RESOURCE_METADATA_PATH =
  "/.well-known/oauth-protected-resource";
/** RFC 8414 authorization-server metadata document. */
export const OAUTH_AUTHORIZATION_SERVER_METADATA_PATH =
  "/.well-known/oauth-authorization-server";

/** Consent surface — an app route so it inherits the NextAuth login redirect. */
export const LOOKUP_OAUTH_AUTHORIZE_PATH = "/lookup/oauth/authorize";
/** OAuth token, registration, and revocation endpoints (public API routes). */
export const LOOKUP_OAUTH_TOKEN_PATH = "/api/lookup/oauth/token";
export const LOOKUP_OAUTH_REGISTER_PATH = "/api/lookup/oauth/register";
export const LOOKUP_OAUTH_REVOKE_PATH = "/api/lookup/oauth/revoke";

/**
 * Resolve the OAuth issuer origin (scheme + host, no trailing slash) for a
 * request. Prefers OAUTH_ISSUER_URL, then proxy-forwarded host/proto (App
 * Runner sits behind a proxy), then the request URL itself.
 */
export function resolveOAuthIssuer(request: Request): string {
  const explicit = process.env.OAUTH_ISSUER_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, "");

  const url = new URL(request.url);
  const forwardedHost = request.headers.get("x-forwarded-host")?.trim();
  const host = forwardedHost || request.headers.get("host")?.trim() || url.host;
  const forwardedProto = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim();
  const proto = forwardedProto || url.protocol.replace(/:$/, "") || "https";
  return `${proto}://${host}`;
}

/** Absolute URL of the protected-resource metadata for WWW-Authenticate hints. */
export function protectedResourceMetadataUrl(request: Request): string {
  return `${resolveOAuthIssuer(request)}${OAUTH_PROTECTED_RESOURCE_METADATA_PATH}`;
}

/** RFC 9728 protected-resource metadata body. */
export function buildProtectedResourceMetadata(request: Request) {
  const issuer = resolveOAuthIssuer(request);
  return {
    resource: `${issuer}${LOOKUP_MCP_RESOURCE_PATH}`,
    authorization_servers: [issuer],
    scopes_supported: [LOOKUP_OAUTH_SCOPE],
    bearer_methods_supported: ["header"],
    resource_documentation: `${issuer}/docs/mcp`,
  } as const;
}

/** RFC 8414 authorization-server metadata body. */
export function buildAuthorizationServerMetadata(request: Request) {
  const issuer = resolveOAuthIssuer(request);
  return {
    issuer,
    authorization_endpoint: `${issuer}${LOOKUP_OAUTH_AUTHORIZE_PATH}`,
    token_endpoint: `${issuer}${LOOKUP_OAUTH_TOKEN_PATH}`,
    registration_endpoint: `${issuer}${LOOKUP_OAUTH_REGISTER_PATH}`,
    revocation_endpoint: `${issuer}${LOOKUP_OAUTH_REVOKE_PATH}`,
    scopes_supported: [LOOKUP_OAUTH_SCOPE],
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none", "client_secret_post"],
  } as const;
}
