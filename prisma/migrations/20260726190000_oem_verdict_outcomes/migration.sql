-- Append-only OEM outcome write-backs (avoids RMW races on OemVerdict.payload).
CREATE TABLE "OemVerdictOutcome" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "verdictId" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "note" TEXT,
    "reportedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reporterTenantId" TEXT NOT NULL,
    CONSTRAINT "OemVerdictOutcome_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "OemVerdictOutcome_tenantId_verdictId_idx" ON "OemVerdictOutcome"("tenantId", "verdictId");
CREATE INDEX "OemVerdictOutcome_verdictId_reportedAt_idx" ON "OemVerdictOutcome"("verdictId", "reportedAt");

ALTER TABLE "OemVerdictOutcome" ADD CONSTRAINT "OemVerdictOutcome_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OemVerdictOutcome" ADD CONSTRAINT "OemVerdictOutcome_verdictId_fkey" FOREIGN KEY ("verdictId") REFERENCES "OemVerdict"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "OemVerdictOutcome" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OemVerdictOutcome" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "OemVerdictOutcome"
  AS PERMISSIVE FOR ALL TO PUBLIC
  USING ("tenantId" = current_setting('app.tenant_id', true))
  WITH CHECK ("tenantId" = current_setting('app.tenant_id', true));
