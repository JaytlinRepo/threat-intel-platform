-- Analyst IDE: product tier, lookup sessions, usage metering, email verification.

ALTER TABLE "Tenant" ADD COLUMN "productKind" TEXT NOT NULL DEFAULT 'enterprise';
ALTER TABLE "Tenant" ADD COLUMN "idePlan" TEXT;
ALTER TABLE "Tenant" ADD COLUMN "usagePeriodStart" TIMESTAMP(3);

ALTER TABLE "User" ADD COLUMN "emailVerifiedAt" TIMESTAMP(3);

CREATE TABLE "LookupSession" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "indicatorType" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "normalizedValue" TEXT NOT NULL,
  "enrichmentJson" JSONB,
  "briefJson" JSONB,
  "mitreTechniqueIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "inferredActivityClass" TEXT,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastViewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LookupSession_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "UsageEvent" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "quantity" INT NOT NULL DEFAULT 1,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "UsageEvent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EmailVerificationToken" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EmailVerificationToken_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "LookupSession_tenantId_userId_lastViewedAt_idx"
  ON "LookupSession"("tenantId", "userId", "lastViewedAt");
CREATE INDEX "LookupSession_tenantId_normalizedValue_idx"
  ON "LookupSession"("tenantId", "normalizedValue");
CREATE INDEX "UsageEvent_tenantId_userId_kind_createdAt_idx"
  ON "UsageEvent"("tenantId", "userId", "kind", "createdAt");
CREATE INDEX "EmailVerificationToken_userId_idx" ON "EmailVerificationToken"("userId");
CREATE INDEX "EmailVerificationToken_tokenHash_idx" ON "EmailVerificationToken"("tokenHash");

ALTER TABLE "LookupSession"
  ADD CONSTRAINT "LookupSession_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LookupSession"
  ADD CONSTRAINT "LookupSession_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UsageEvent"
  ADD CONSTRAINT "UsageEvent_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UsageEvent"
  ADD CONSTRAINT "UsageEvent_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EmailVerificationToken"
  ADD CONSTRAINT "EmailVerificationToken_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "LookupSession" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "UsageEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "EmailVerificationToken" ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "LookupSession"
  USING ("tenantId" = current_setting('app.tenant_id', true))
  WITH CHECK ("tenantId" = current_setting('app.tenant_id', true));
ALTER TABLE "LookupSession" FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "UsageEvent"
  USING ("tenantId" = current_setting('app.tenant_id', true))
  WITH CHECK ("tenantId" = current_setting('app.tenant_id', true));
ALTER TABLE "UsageEvent" FORCE ROW LEVEL SECURITY;

CREATE POLICY user_token_isolation ON "EmailVerificationToken"
  USING (
    "userId" = current_setting('app.auth_user_id', true)
    OR nullif(current_setting('app.auth_email_verify_hash', true), '') IS NOT NULL
      AND "tokenHash" = current_setting('app.auth_email_verify_hash', true)
  )
  WITH CHECK ("userId" = current_setting('app.auth_user_id', true));
ALTER TABLE "EmailVerificationToken" FORCE ROW LEVEL SECURITY;
