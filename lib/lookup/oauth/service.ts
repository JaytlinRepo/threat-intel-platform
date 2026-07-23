/**
 * Lookup MCP OAuth 2.1 service layer — PKCE verification, grant validation, and
 * token minting/rotation. Route handlers stay thin; all crypto and RLS-context
 * wrapping lives here.
 *
 * Security spine:
 * - Authorization codes and tokens are stored ONLY as peppered-HMAC hashes.
 * - PKCE S256 is required (no plaintext `plain` method).
 * - Access tokens are short-lived; refresh tokens rotate on every use with
 *   reuse-detection (presenting a rotated/revoked refresh token nukes the whole
 *   token family for that user).
 * - Every minted token resolves to {tenantId, userId} so the existing plan and
 *   quota checks on the MCP path apply unchanged.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import {
  generateOAuthAccessToken,
  generateOAuthRefreshToken,
  generateOAuthAuthorizationCode,
  hashOAuthToken,
} from "@/lib/api/api-key-crypto";
import {
  withTenantContext,
  withAuthOAuthGrantHashContext,
  withAuthOAuthTokenHashContext,
} from "@/lib/db/tenant-context";
import {
  createAuthorizationCode,
  findAuthorizationCodeByHash,
  consumeAuthorizationCode,
  createAccessToken,
  createRefreshToken,
  findAccessTokenByHash,
  findRefreshTokenByHash,
  rotateRefreshToken,
  touchAccessTokenUsage,
  revokeAccessTokenById,
  revokeRefreshTokenById,
  revokeAccessTokensForUser,
  revokeRefreshTokensForUser,
  findOAuthClientByClientId,
} from "@/lib/persistence/repositories/oauth";
import {
  LOOKUP_OAUTH_SCOPE,
  OAUTH_ACCESS_TOKEN_TTL_SECONDS,
  OAUTH_REFRESH_TOKEN_TTL_SECONDS,
  OAUTH_AUTHORIZATION_CODE_TTL_SECONDS,
} from "./config";

export interface OAuthTokenResponse {
  access_token: string;
  token_type: "Bearer";
  expires_in: number;
  refresh_token: string;
  scope: string;
}

export class OAuthError extends Error {
  constructor(
    readonly code: string,
    readonly description: string,
    readonly status = 400
  ) {
    super(description);
    this.name = "OAuthError";
  }
}

function base64UrlSha256(input: string): string {
  return createHash("sha256").update(input).digest("base64url");
}

/** RFC 7636 §4.6 — verify code_verifier against the stored S256 challenge. */
export function verifyPkceS256(codeVerifier: string, codeChallenge: string): boolean {
  const computed = base64UrlSha256(codeVerifier);
  const a = Buffer.from(computed);
  const b = Buffer.from(codeChallenge);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Mint a single-use authorization code after the user approves consent. Runs
 * under the user's tenant context so the RLS WITH CHECK passes.
 */
export async function issueAuthorizationCode(input: {
  clientId: string;
  tenantId: string;
  userId: string;
  redirectUri: string;
  scope: string;
  codeChallenge: string;
  codeChallengeMethod: string;
}): Promise<string> {
  const { code, codeHash } = generateOAuthAuthorizationCode();
  const expiresAt = new Date(Date.now() + OAUTH_AUTHORIZATION_CODE_TTL_SECONDS * 1000);
  await withTenantContext(input.tenantId, () =>
    createAuthorizationCode({
      codeHash,
      clientId: input.clientId,
      tenantId: input.tenantId,
      userId: input.userId,
      redirectUri: input.redirectUri,
      scope: input.scope,
      codeChallenge: input.codeChallenge,
      codeChallengeMethod: input.codeChallengeMethod,
      expiresAt,
    })
  );
  return code;
}

async function mintTokenPair(input: {
  clientId: string;
  tenantId: string;
  userId: string;
  scope: string;
}): Promise<OAuthTokenResponse & { accessTokenId: string; refreshTokenId: string }> {
  const access = generateOAuthAccessToken();
  const refresh = generateOAuthRefreshToken();
  const now = Date.now();

  const minted = await withTenantContext(input.tenantId, async () => {
    const accessRow = await createAccessToken({
      tokenHash: access.tokenHash,
      clientId: input.clientId,
      tenantId: input.tenantId,
      userId: input.userId,
      scope: input.scope,
      expiresAt: new Date(now + OAUTH_ACCESS_TOKEN_TTL_SECONDS * 1000),
    });
    const refreshRow = await createRefreshToken({
      tokenHash: refresh.tokenHash,
      clientId: input.clientId,
      tenantId: input.tenantId,
      userId: input.userId,
      scope: input.scope,
      expiresAt: new Date(now + OAUTH_REFRESH_TOKEN_TTL_SECONDS * 1000),
    });
    return { accessTokenId: accessRow.id, refreshTokenId: refreshRow.id };
  });

  return {
    access_token: access.token,
    token_type: "Bearer",
    expires_in: OAUTH_ACCESS_TOKEN_TTL_SECONDS,
    refresh_token: refresh.token,
    scope: input.scope,
    accessTokenId: minted.accessTokenId,
    refreshTokenId: minted.refreshTokenId,
  };
}

/** authorization_code grant — validate PKCE + single-use, then mint tokens. */
export async function exchangeAuthorizationCode(input: {
  code: string;
  clientId: string;
  redirectUri: string;
  codeVerifier: string;
}): Promise<OAuthTokenResponse> {
  const codeHash = hashOAuthToken(input.code);

  const row = await withAuthOAuthGrantHashContext(codeHash, () =>
    findAuthorizationCodeByHash(codeHash)
  );
  if (!row) throw new OAuthError("invalid_grant", "Authorization code not found");

  // Single-use: a replay means the code is compromised — refuse.
  if (row.consumedAt) {
    throw new OAuthError("invalid_grant", "Authorization code already used");
  }
  if (row.expiresAt.getTime() <= Date.now()) {
    throw new OAuthError("invalid_grant", "Authorization code expired");
  }
  if (row.clientId !== input.clientId) {
    throw new OAuthError("invalid_grant", "Client mismatch");
  }
  if (row.redirectUri !== input.redirectUri) {
    throw new OAuthError("invalid_grant", "Redirect URI mismatch");
  }
  if (!verifyPkceS256(input.codeVerifier, row.codeChallenge)) {
    throw new OAuthError("invalid_grant", "PKCE verification failed");
  }

  // Claim the code before minting so a concurrent redeemer cannot also succeed.
  const claimed = await withTenantContext(row.tenantId, () =>
    consumeAuthorizationCode(row.id)
  );
  if (!claimed) {
    throw new OAuthError("invalid_grant", "Authorization code already used");
  }

  const pair = await mintTokenPair({
    clientId: row.clientId,
    tenantId: row.tenantId,
    userId: row.userId,
    scope: row.scope,
  });
  return {
    access_token: pair.access_token,
    token_type: pair.token_type,
    expires_in: pair.expires_in,
    refresh_token: pair.refresh_token,
    scope: pair.scope,
  };
}

/** refresh_token grant — rotate with reuse-detection, then mint a new pair. */
export async function refreshAccessToken(input: {
  refreshToken: string;
  clientId: string;
}): Promise<OAuthTokenResponse> {
  const tokenHash = hashOAuthToken(input.refreshToken);

  const row = await withAuthOAuthGrantHashContext(tokenHash, () =>
    findRefreshTokenByHash(tokenHash)
  );
  if (!row) throw new OAuthError("invalid_grant", "Refresh token not found");

  if (row.clientId !== input.clientId) {
    throw new OAuthError("invalid_grant", "Client mismatch");
  }

  // Reuse detection: a revoked/rotated refresh token being presented again is a
  // strong signal the token family is compromised — revoke the whole family.
  if (row.revokedAt || row.rotatedToId) {
    await withTenantContext(row.tenantId, async () => {
      await revokeRefreshTokensForUser(row.tenantId, row.userId);
      await revokeAccessTokensForUser(row.tenantId, row.userId);
    });
    throw new OAuthError(
      "invalid_grant",
      "Refresh token reuse detected; token family revoked"
    );
  }

  if (row.expiresAt.getTime() <= Date.now()) {
    throw new OAuthError("invalid_grant", "Refresh token expired");
  }

  const pair = await mintTokenPair({
    clientId: row.clientId,
    tenantId: row.tenantId,
    userId: row.userId,
    scope: row.scope,
  });

  // Atomic rotate onto the new refresh row id. Loser of a parallel refresh
  // revokes the tokens it just minted and fails closed.
  const rotated = await withTenantContext(row.tenantId, () =>
    rotateRefreshToken(row.id, pair.refreshTokenId)
  );
  if (!rotated) {
    await withTenantContext(row.tenantId, async () => {
      await revokeAccessTokenById(pair.accessTokenId);
      await revokeRefreshTokenById(pair.refreshTokenId);
    });
    throw new OAuthError("invalid_grant", "Refresh token already rotated");
  }

  return {
    access_token: pair.access_token,
    token_type: pair.token_type,
    expires_in: pair.expires_in,
    refresh_token: pair.refresh_token,
    scope: pair.scope,
  };
}

export function defaultScope(): string {
  return LOOKUP_OAUTH_SCOPE;
}

export async function loadClient(clientId: string) {
  return findOAuthClientByClientId(clientId);
}

/**
 * RFC 7009 revocation — best-effort revoke of an access OR refresh token. Always
 * succeeds silently (never leaks whether the token existed).
 */
export async function revokeToken(token: string): Promise<void> {
  const tokenHash = hashOAuthToken(token);

  // Try access-token table first (its own GUC), then refresh (grant GUC).
  const access = await withAuthOAuthTokenHashContext(tokenHash, () =>
    findAccessTokenByHash(tokenHash)
  );
  if (access) {
    await withTenantContext(access.tenantId, () =>
      revokeAccessTokenById(access.id)
    );
    return;
  }

  const refresh = await withAuthOAuthGrantHashContext(tokenHash, () =>
    findRefreshTokenByHash(tokenHash)
  );
  if (refresh) {
    await withTenantContext(refresh.tenantId, () =>
      revokeRefreshTokenById(refresh.id)
    );
  }
}

export interface OAuthTokenIdentity {
  tenantId: string;
  userId: string;
  clientId: string;
  scope: string;
}

/**
 * Resolve an `lat_…` bearer to its {tenantId, userId}. Returns null when the
 * token is unknown, expired, or revoked. The caller then runs the SAME
 * plan/quota gating as the personal-token path — OAuth only proves identity.
 */
export async function authenticateOAuthAccessToken(
  token: string
): Promise<OAuthTokenIdentity | null> {
  const tokenHash = hashOAuthToken(token);

  const row = await withAuthOAuthTokenHashContext(tokenHash, () =>
    findAccessTokenByHash(tokenHash)
  );
  if (!row) return null;
  if (row.revokedAt) return null;
  if (row.expiresAt.getTime() <= Date.now()) return null;

  await withTenantContext(row.tenantId, () => touchAccessTokenUsage(row.id));

  return {
    tenantId: row.tenantId,
    userId: row.userId,
    clientId: row.clientId,
    scope: row.scope,
  };
}
