-- Legal acceptance records — GDPR/SOC 2 evidence of Terms, Privacy, and DPA consent.

CREATE TABLE "UserLegalAcceptance" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "documentId" TEXT NOT NULL,
  "documentVersion" TEXT NOT NULL,
  "acceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "sourceIp" TEXT,
  CONSTRAINT "UserLegalAcceptance_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TenantLegalAcceptance" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "documentId" TEXT NOT NULL,
  "documentVersion" TEXT NOT NULL,
  "acceptedByUserId" TEXT NOT NULL,
  "acceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "sourceIp" TEXT,
  CONSTRAINT "TenantLegalAcceptance_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "UserLegalAcceptance_tenantId_userId_documentId_documentVersion_key"
  ON "UserLegalAcceptance"("tenantId", "userId", "documentId", "documentVersion");
CREATE INDEX "UserLegalAcceptance_tenantId_userId_idx" ON "UserLegalAcceptance"("tenantId", "userId");

CREATE UNIQUE INDEX "TenantLegalAcceptance_tenantId_documentId_documentVersion_key"
  ON "TenantLegalAcceptance"("tenantId", "documentId", "documentVersion");

ALTER TABLE "UserLegalAcceptance"
  ADD CONSTRAINT "UserLegalAcceptance_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TenantLegalAcceptance"
  ADD CONSTRAINT "TenantLegalAcceptance_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "UserLegalAcceptance" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TenantLegalAcceptance" ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "UserLegalAcceptance"
  USING ("tenantId" = current_setting('app.tenant_id', true))
  WITH CHECK ("tenantId" = current_setting('app.tenant_id', true));
ALTER TABLE "UserLegalAcceptance" FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "TenantLegalAcceptance"
  USING ("tenantId" = current_setting('app.tenant_id', true))
  WITH CHECK ("tenantId" = current_setting('app.tenant_id', true));
ALTER TABLE "TenantLegalAcceptance" FORCE ROW LEVEL SECURITY;
