/**
 * Lookup MCP OAuth 2.1 persistence. Thin data access over the OAuth tables;
 * callers are responsible for wrapping the pre-tenant finders in the matching
 * RLS GUC context (withAuthOAuthGrantHashContext / withAuthOAuthTokenHashContext)
 * and the writers in withTenantContext, exactly like the personal-API-key path.
 *
 * OAuthClient has no RLS (anonymous public registry), so its helpers run without
 * any tenant/GUC context.
 */
import { getDb } from "@/lib/db/transaction-context";

// --- Clients (RFC 7591 dynamic registration) --------------------------------

export async function createOAuthClient(input: {
  clientId: string;
  clientSecretHash?: string | null;
  clientName?: string | null;
  redirectUris: string[];
  grantTypes: string[];
  responseTypes: string[];
  scope?: string | null;
  tokenEndpointAuthMethod: string;
}) {
  return getDb().oAuthClient.create({
    data: {
      clientId: input.clientId,
      clientSecretHash: input.clientSecretHash ?? null,
      clientName: input.clientName ?? null,
      redirectUris: input.redirectUris,
      grantTypes: input.grantTypes,
      responseTypes: input.responseTypes,
      scope: input.scope ?? null,
      tokenEndpointAuthMethod: input.tokenEndpointAuthMethod,
    },
  });
}

export async function findOAuthClientByClientId(clientId: string) {
  return getDb().oAuthClient.findUnique({ where: { clientId } });
}

// --- Authorization codes (single-use, PKCE) ---------------------------------

export async function createAuthorizationCode(input: {
  codeHash: string;
  clientId: string;
  tenantId: string;
  userId: string;
  redirectUri: string;
  scope: string;
  codeChallenge: string;
  codeChallengeMethod: string;
  expiresAt: Date;
}) {
  return getDb().oAuthAuthorizationCode.create({ data: input });
}

/** Run under withAuthOAuthGrantHashContext(codeHash). */
export async function findAuthorizationCodeByHash(codeHash: string) {
  return getDb().oAuthAuthorizationCode.findUnique({ where: { codeHash } });
}

export async function consumeAuthorizationCode(id: string): Promise<boolean> {
  // Atomic single-use: only one concurrent redeemer can flip consumedAt.
  const res = await getDb().oAuthAuthorizationCode.updateMany({
    where: { id, consumedAt: null },
    data: { consumedAt: new Date() },
  });
  return res.count === 1;
}

// --- Access tokens ----------------------------------------------------------

export async function createAccessToken(input: {
  tokenHash: string;
  clientId: string;
  tenantId: string;
  userId: string;
  scope: string;
  expiresAt: Date;
}) {
  return getDb().oAuthAccessToken.create({ data: input });
}

/** Run under withAuthOAuthTokenHashContext(tokenHash). */
export async function findAccessTokenByHash(tokenHash: string) {
  return getDb().oAuthAccessToken.findUnique({ where: { tokenHash } });
}

export async function touchAccessTokenUsage(id: string): Promise<void> {
  await getDb().oAuthAccessToken.update({
    where: { id },
    data: { lastUsedAt: new Date() },
  });
}

export async function revokeAccessTokenById(id: string): Promise<void> {
  await getDb().oAuthAccessToken.update({
    where: { id },
    data: { revokedAt: new Date() },
  });
}

export async function revokeAccessTokensForUser(
  tenantId: string,
  userId: string
): Promise<number> {
  const res = await getDb().oAuthAccessToken.updateMany({
    where: { tenantId, userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return res.count;
}

// --- Refresh tokens (rotated on use) ----------------------------------------

export async function createRefreshToken(input: {
  tokenHash: string;
  clientId: string;
  tenantId: string;
  userId: string;
  scope: string;
  expiresAt: Date;
}) {
  return getDb().oAuthRefreshToken.create({ data: input });
}

/** Run under withAuthOAuthGrantHashContext(tokenHash). */
export async function findRefreshTokenByHash(tokenHash: string) {
  return getDb().oAuthRefreshToken.findUnique({ where: { tokenHash } });
}

/** Mark the old refresh token consumed and point it at its successor.
 *  Returns false when another request already rotated/revoked it. */
export async function rotateRefreshToken(
  oldId: string,
  newRefreshTokenId: string
): Promise<boolean> {
  const res = await getDb().oAuthRefreshToken.updateMany({
    where: { id: oldId, revokedAt: null, rotatedToId: null },
    data: { revokedAt: new Date(), rotatedToId: newRefreshTokenId },
  });
  return res.count === 1;
}

export async function revokeRefreshTokenById(id: string): Promise<void> {
  await getDb().oAuthRefreshToken.update({
    where: { id },
    data: { revokedAt: new Date() },
  });
}

export async function revokeRefreshTokensForUser(
  tenantId: string,
  userId: string
): Promise<number> {
  const res = await getDb().oAuthRefreshToken.updateMany({
    where: { tenantId, userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return res.count;
}

// --- Connected-app summaries (account UI) ------------------------------------

export interface ConnectedApp {
  clientId: string;
  clientName: string | null;
  connectedAt: string;
  lastUsedAt: string | null;
}

/**
 * Apps the user currently has a live connection to — one row per client that
 * holds a non-revoked, unexpired refresh token. Runs under withTenantContext.
 */
export async function listConnectedAppsForUser(
  tenantId: string,
  userId: string
): Promise<ConnectedApp[]> {
  const now = new Date();
  const refresh = await getDb().oAuthRefreshToken.findMany({
    where: { tenantId, userId, revokedAt: null, expiresAt: { gt: now } },
    orderBy: { createdAt: "asc" },
    select: { clientId: true, createdAt: true },
  });
  if (refresh.length === 0) return [];

  const connectedAt = new Map<string, Date>();
  for (const r of refresh) {
    if (!connectedAt.has(r.clientId)) connectedAt.set(r.clientId, r.createdAt);
  }

  const access = await getDb().oAuthAccessToken.findMany({
    where: { tenantId, userId, clientId: { in: [...connectedAt.keys()] } },
    select: { clientId: true, lastUsedAt: true },
  });
  const lastUsed = new Map<string, Date>();
  for (const a of access) {
    if (!a.lastUsedAt) continue;
    const cur = lastUsed.get(a.clientId);
    if (!cur || a.lastUsedAt > cur) lastUsed.set(a.clientId, a.lastUsedAt);
  }

  const clients = await getDb().oAuthClient.findMany({
    where: { clientId: { in: [...connectedAt.keys()] } },
    select: { clientId: true, clientName: true },
  });
  const names = new Map(clients.map((c) => [c.clientId, c.clientName]));

  return [...connectedAt.entries()].map(([clientId, createdAt]) => ({
    clientId,
    clientName: names.get(clientId) ?? null,
    connectedAt: createdAt.toISOString(),
    lastUsedAt: lastUsed.get(clientId)?.toISOString() ?? null,
  }));
}

/** Revoke every access + refresh token this user holds for one client. */
export async function revokeConnectedAppForUser(
  tenantId: string,
  userId: string,
  clientId: string
): Promise<number> {
  const now = new Date();
  const access = await getDb().oAuthAccessToken.updateMany({
    where: { tenantId, userId, clientId, revokedAt: null },
    data: { revokedAt: now },
  });
  const refresh = await getDb().oAuthRefreshToken.updateMany({
    where: { tenantId, userId, clientId, revokedAt: null },
    data: { revokedAt: now },
  });
  return access.count + refresh.count;
}
