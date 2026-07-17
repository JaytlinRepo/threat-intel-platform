-- CVE Lookup sessions (tenant-scoped) + shared AI assessment cache (cross-tenant).

CREATE TABLE "CveLookupSession" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "cveId" TEXT NOT NULL,
    "dossierJson" JSONB,
    "assessmentJson" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastViewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CveLookupSession_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CveLookupSession_tenantId_userId_cveId_key"
  ON "CveLookupSession"("tenantId", "userId", "cveId");
CREATE INDEX "CveLookupSession_tenantId_userId_lastViewedAt_idx"
  ON "CveLookupSession"("tenantId", "userId", "lastViewedAt");

ALTER TABLE "CveLookupSession"
  ADD CONSTRAINT "CveLookupSession_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CveLookupSession"
  ADD CONSTRAINT "CveLookupSession_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "CveLookupSession" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "CveLookupSession"
  USING ("tenantId" = current_setting('app.tenant_id', true));
ALTER TABLE "CveLookupSession" FORCE ROW LEVEL SECURITY;

-- Shared CVE assessment cache — public synthesis only, no RLS (mirrors IdeBriefCache).
CREATE TABLE "IdeCveAssessmentCache" (
    "cveId" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "lastFetchedByTenantId" TEXT,
    CONSTRAINT "IdeCveAssessmentCache_pkey" PRIMARY KEY ("cveId")
);

CREATE INDEX "IdeCveAssessmentCache_expiresAt_idx" ON "IdeCveAssessmentCache"("expiresAt");
