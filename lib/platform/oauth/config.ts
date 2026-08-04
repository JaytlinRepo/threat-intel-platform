/**
 * Platform MCP OAuth 2.1 configuration.
 *
 * The Platform MCP is a SEPARATE protected resource from the Lookup MCP, gated
 * on enterprise accounts (Tenant.productKind === "enterprise") rather than
 * analyst_ide. It reuses the Lookup authorization server's scope-agnostic
 * machinery — DCR (registration), the token endpoint (authorization_code +
 * refresh_token, PKCE S256, refresh rotation), and revocation — because none of
 * those validate scope or resource. The ONLY platform-specific surfaces are:
 *   - this config + the two discovery documents (protected-resource + AS),
 *   - the enterprise consent screen (app/platform/oauth/authorize), which stamps
 *     the authorization code with PLATFORM_OAUTH_SCOPE.
 *
 * TOPOLOGY — path-based issuer (RFC 8414 §3.1). Two MCP resources share one
 * origin, so they need two distinct authorization-server metadata documents.
 * The Lookup AS lives at the root (`/.well-known/oauth-authorization-server`);
 * the Platform AS uses a path-component issuer (`<origin>/platform`) whose
 * metadata is served at `/.well-known/oauth-authorization-server/platform`.
 * This keeps the working Lookup consent flow completely untouched. A client
 * that only probes the root AS document will not discover the platform consent
 * (fallback would be a scope/resource-aware shared authorize endpoint — NOT
 * built, to avoid modifying the shipped Lookup path).
 */

import {
  resolveOAuthIssuer,
  LOOKUP_OAUTH_TOKEN_PATH,
  LOOKUP_OAUTH_REGISTER_PATH,
  LOOKUP_OAUTH_REVOKE_PATH,
} from "@/lib/lookup/oauth/config";

/** Single scope granting Platform MCP tool access as the authorizing account. */
export const PLATFORM_OAUTH_SCOPE = "platform";

/** MCP resource endpoint (the protected resource this AS guards). */
export const PLATFORM_MCP_RESOURCE_PATH = "/api/enterprise/mcp";

/** Consent surface — enterprise-gated, an app route so it inherits app login. */
export const PLATFORM_OAUTH_AUTHORIZE_PATH = "/platform/oauth/authorize";

/**
 * Path component appended to the origin to form the platform AS issuer. Its
 * metadata document is served at `/.well-known/oauth-authorization-server` +
 * this path (RFC 8414 path-insertion).
 */
export const PLATFORM_OAUTH_ISSUER_PATH = "/platform";

/** RFC 9728 protected-resource metadata document for the platform resource. */
export const PLATFORM_OAUTH_PROTECTED_RESOURCE_METADATA_PATH =
  "/.well-known/oauth-protected-resource/api/enterprise/mcp";
/** RFC 8414 authorization-server metadata document for the platform issuer. */
export const PLATFORM_OAUTH_AUTHORIZATION_SERVER_METADATA_PATH =
  "/.well-known/oauth-authorization-server/platform";

/** Platform AS issuer (origin + path component). */
export function resolvePlatformOAuthIssuer(request: Request): string {
  return `${resolveOAuthIssuer(request)}${PLATFORM_OAUTH_ISSUER_PATH}`;
}

/** Absolute URL of the platform protected-resource metadata (for the 401 hint). */
export function platformProtectedResourceMetadataUrl(request: Request): string {
  return `${resolveOAuthIssuer(request)}${PLATFORM_OAUTH_PROTECTED_RESOURCE_METADATA_PATH}`;
}

/** RFC 9728 protected-resource metadata body. */
export function buildPlatformProtectedResourceMetadata(request: Request) {
  const origin = resolveOAuthIssuer(request);
  return {
    resource: `${origin}${PLATFORM_MCP_RESOURCE_PATH}`,
    authorization_servers: [`${origin}${PLATFORM_OAUTH_ISSUER_PATH}`],
    scopes_supported: [PLATFORM_OAUTH_SCOPE],
    bearer_methods_supported: ["header"],
    resource_documentation: `${origin}/docs/mcp`,
  } as const;
}

/**
 * RFC 8414 authorization-server metadata body. The token/registration/revocation
 * endpoints intentionally point at the existing Lookup OAuth endpoints — they are
 * scope-agnostic and mint tokens from whatever the authorization code carries, so
 * a platform-scoped code produces a platform token through the same machinery.
 */
export function buildPlatformAuthorizationServerMetadata(request: Request) {
  const origin = resolveOAuthIssuer(request);
  return {
    issuer: `${origin}${PLATFORM_OAUTH_ISSUER_PATH}`,
    authorization_endpoint: `${origin}${PLATFORM_OAUTH_AUTHORIZE_PATH}`,
    token_endpoint: `${origin}${LOOKUP_OAUTH_TOKEN_PATH}`,
    registration_endpoint: `${origin}${LOOKUP_OAUTH_REGISTER_PATH}`,
    revocation_endpoint: `${origin}${LOOKUP_OAUTH_REVOKE_PATH}`,
    scopes_supported: [PLATFORM_OAUTH_SCOPE],
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none", "client_secret_post"],
  } as const;
}
