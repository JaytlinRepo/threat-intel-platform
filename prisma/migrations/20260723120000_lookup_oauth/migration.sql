-- Lookup MCP OAuth 2.1 storage: a public client registry (anonymous DCR) plus
-- three tenant-scoped grant tables (authorization codes, access tokens, refresh
-- tokens). The grant tables resolve to {tenantId, userId} so every existing
-- plan/quota check on the MCP path applies unchanged — OAuth only proves which
-- account is calling.
--
-- RLS model (mirrors PersonalApiKey): tenant-scoped tables are FORCE RLS with a
-- dual-clause policy. Normal access is gated on app.tenant_id; a pre-tenant auth
-- lookup is allowed ONLY when the caller presents the exact hash it is searching
-- for (app.auth_oauth_token_hash for access tokens on the MCP path,
-- app.auth_oauth_grant_hash for codes/refresh tokens at the token endpoint).
-- A context-less connection matches nothing. WITH CHECK always pins app.tenant_id
-- so the auth-lookup path can read but never write across tenants.

-- CreateTable: OAuthClient — public client registry, no tenant/user columns, so
-- deliberately NOT row-level secured (registration is anonymous by RFC 7591; the
-- user identity is bound later at the authorize step, not here).
CREATE TABLE "OAuthClient" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "clientSecretHash" TEXT,
    "clientName" TEXT,
    "redirectUris" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "grantTypes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "responseTypes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "scope" TEXT,
    "tokenEndpointAuthMethod" TEXT NOT NULL DEFAULT 'none',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OAuthClient_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OAuthClient_clientId_key" ON "OAuthClient"("clientId");
CREATE INDEX "OAuthClient_createdAt_idx" ON "OAuthClient"("createdAt");

-- CreateTable: OAuthAuthorizationCode — single-use PKCE code, ~60s TTL.
CREATE TABLE "OAuthAuthorizationCode" (
    "id" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "redirectUri" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "codeChallenge" TEXT NOT NULL,
    "codeChallengeMethod" TEXT NOT NULL DEFAULT 'S256',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OAuthAuthorizationCode_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OAuthAuthorizationCode_codeHash_key" ON "OAuthAuthorizationCode"("codeHash");
CREATE INDEX "OAuthAuthorizationCode_tenantId_userId_idx" ON "OAuthAuthorizationCode"("tenantId", "userId");
CREATE INDEX "OAuthAuthorizationCode_expiresAt_idx" ON "OAuthAuthorizationCode"("expiresAt");

ALTER TABLE "OAuthAuthorizationCode" ADD CONSTRAINT "OAuthAuthorizationCode_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateTable: OAuthAccessToken — opaque bearer, ~15min TTL.
CREATE TABLE "OAuthAccessToken" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "lastUsedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OAuthAccessToken_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OAuthAccessToken_tokenHash_key" ON "OAuthAccessToken"("tokenHash");
CREATE INDEX "OAuthAccessToken_tenantId_userId_idx" ON "OAuthAccessToken"("tenantId", "userId");
CREATE INDEX "OAuthAccessToken_expiresAt_idx" ON "OAuthAccessToken"("expiresAt");

ALTER TABLE "OAuthAccessToken" ADD CONSTRAINT "OAuthAccessToken_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateTable: OAuthRefreshToken — opaque, ~60day TTL, rotated on use.
CREATE TABLE "OAuthRefreshToken" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "rotatedToId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OAuthRefreshToken_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OAuthRefreshToken_tokenHash_key" ON "OAuthRefreshToken"("tokenHash");
CREATE INDEX "OAuthRefreshToken_tenantId_userId_idx" ON "OAuthRefreshToken"("tenantId", "userId");
CREATE INDEX "OAuthRefreshToken_expiresAt_idx" ON "OAuthRefreshToken"("expiresAt");

ALTER TABLE "OAuthRefreshToken" ADD CONSTRAINT "OAuthRefreshToken_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Row-level security: tenant isolation with a pre-tenant auth-lookup escape hatch
-- (same shape as PersonalApiKey). nullif(...,'') guards against an empty/unset GUC
-- matching an empty hash; WITH CHECK always pins app.tenant_id so writes never
-- cross tenants even on the auth-lookup path.

ALTER TABLE "OAuthAuthorizationCode" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OAuthAuthorizationCode" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "OAuthAuthorizationCode";
CREATE POLICY tenant_isolation ON "OAuthAuthorizationCode"
  USING (
    "tenantId" = current_setting('app.tenant_id', true)
    OR (
      nullif(current_setting('app.auth_oauth_grant_hash', true), '') IS NOT NULL
      AND "codeHash" = current_setting('app.auth_oauth_grant_hash', true)
    )
  )
  WITH CHECK ("tenantId" = current_setting('app.tenant_id', true));

ALTER TABLE "OAuthAccessToken" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OAuthAccessToken" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "OAuthAccessToken";
CREATE POLICY tenant_isolation ON "OAuthAccessToken"
  USING (
    "tenantId" = current_setting('app.tenant_id', true)
    OR (
      nullif(current_setting('app.auth_oauth_token_hash', true), '') IS NOT NULL
      AND "tokenHash" = current_setting('app.auth_oauth_token_hash', true)
    )
  )
  WITH CHECK ("tenantId" = current_setting('app.tenant_id', true));

ALTER TABLE "OAuthRefreshToken" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OAuthRefreshToken" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "OAuthRefreshToken";
CREATE POLICY tenant_isolation ON "OAuthRefreshToken"
  USING (
    "tenantId" = current_setting('app.tenant_id', true)
    OR (
      nullif(current_setting('app.auth_oauth_grant_hash', true), '') IS NOT NULL
      AND "tokenHash" = current_setting('app.auth_oauth_grant_hash', true)
    )
  )
  WITH CHECK ("tenantId" = current_setting('app.tenant_id', true));
