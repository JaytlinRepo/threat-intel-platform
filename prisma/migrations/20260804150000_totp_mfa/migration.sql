-- Authenticator MFA for local password sign-in.

CREATE TABLE "TotpCredential" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "secretCiphertext" TEXT NOT NULL,
  "enrolledAt" TIMESTAMP(3),
  "lastUsedStep" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TotpCredential_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TotpCredential_userId_key" ON "TotpCredential"("userId");
CREATE INDEX "TotpCredential_tenantId_idx" ON "TotpCredential"("tenantId");

ALTER TABLE "TotpCredential"
  ADD CONSTRAINT "TotpCredential_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "TotpRecoveryCode" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "codeHash" TEXT NOT NULL,
  "usedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TotpRecoveryCode_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "TotpRecoveryCode_tenantId_userId_idx" ON "TotpRecoveryCode"("tenantId", "userId");
CREATE INDEX "TotpRecoveryCode_codeHash_idx" ON "TotpRecoveryCode"("codeHash");

ALTER TABLE "TotpRecoveryCode"
  ADD CONSTRAINT "TotpRecoveryCode_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "MfaLoginChallenge" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "publicToken" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "channel" TEXT NOT NULL,
  "phoneTokenHash" TEXT,
  "phoneTokenExpiresAt" TIMESTAMP(3),
  "loginTokenHash" TEXT,
  "loginTokenExpiresAt" TIMESTAMP(3),
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MfaLoginChallenge_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MfaLoginChallenge_userId_key" ON "MfaLoginChallenge"("userId");
CREATE UNIQUE INDEX "MfaLoginChallenge_publicToken_key" ON "MfaLoginChallenge"("publicToken");
CREATE INDEX "MfaLoginChallenge_loginTokenHash_idx" ON "MfaLoginChallenge"("loginTokenHash");
CREATE INDEX "MfaLoginChallenge_expiresAt_idx" ON "MfaLoginChallenge"("expiresAt");

ALTER TABLE "TotpCredential" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "TotpCredential"
  USING ("tenantId" = current_setting('app.tenant_id', true))
  WITH CHECK ("tenantId" = current_setting('app.tenant_id', true));
ALTER TABLE "TotpCredential" FORCE ROW LEVEL SECURITY;

ALTER TABLE "TotpRecoveryCode" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "TotpRecoveryCode"
  USING ("tenantId" = current_setting('app.tenant_id', true))
  WITH CHECK ("tenantId" = current_setting('app.tenant_id', true));
ALTER TABLE "TotpRecoveryCode" FORCE ROW LEVEL SECURITY;
