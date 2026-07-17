-- Tenant-scoped verdict outcome ledger (RLS-isolated) + anonymized cross-tenant
-- calibration samples. The raw ledger holds tenant indicator values + evidence,
-- so it is tenant-isolated exactly like the other tenant tables; calibration
-- statistics are derived only from the anonymized sample table.

-- CreateTable: raw ledger (tenant-scoped)
CREATE TABLE "VerdictLedgerEntry" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "indicatorId" TEXT NOT NULL,
    "indicatorType" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "scoredAt" TIMESTAMP(3) NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "bucket" TEXT NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,
    "sourceCount" INTEGER NOT NULL,
    "pinnedParams" JSONB NOT NULL,
    "evidenceSnapshot" JSONB NOT NULL,
    "outcomeDisposition" TEXT,
    "outcomeRevealedAt" TIMESTAMP(3),
    "outcomeSources" TEXT[],
    "leadTimeDays" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VerdictLedgerEntry_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "VerdictLedgerEntry_tenantId_idx" ON "VerdictLedgerEntry"("tenantId");
CREATE INDEX "VerdictLedgerEntry_outcomeDisposition_scoredAt_idx" ON "VerdictLedgerEntry"("outcomeDisposition", "scoredAt");
CREATE UNIQUE INDEX "VerdictLedgerEntry_tenantId_indicatorId_scoredAt_key" ON "VerdictLedgerEntry"("tenantId", "indicatorId", "scoredAt");

-- Tenant FK (cascade) — same pattern as Indicator / Evidence.
ALTER TABLE "VerdictLedgerEntry" ADD CONSTRAINT "VerdictLedgerEntry_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Row-level security: strict tenant isolation (mirrors the app's other tenant
-- tables). current_setting('app.tenant_id', true) is NULL when unset, so a
-- context-less connection sees/writes nothing. FORCE applies it to the owner too.
ALTER TABLE "VerdictLedgerEntry" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "VerdictLedgerEntry" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "VerdictLedgerEntry";
CREATE POLICY tenant_isolation ON "VerdictLedgerEntry"
  USING ("tenantId" = current_setting('app.tenant_id', true))
  WITH CHECK ("tenantId" = current_setting('app.tenant_id', true));

-- CreateTable: anonymized cross-tenant calibration samples (no RLS — carries
-- nothing tenant-identifying: no tenantId, value, indicatorId, or evidence).
CREATE TABLE "ModelCalibrationSample" (
    "id" TEXT NOT NULL,
    "indicatorType" TEXT NOT NULL,
    "scoredAt" TIMESTAMP(3) NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "bucket" TEXT NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,
    "disposition" TEXT NOT NULL,
    "leadTimeDays" DOUBLE PRECISION,
    "revealedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ModelCalibrationSample_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ModelCalibrationSample_bucket_idx" ON "ModelCalibrationSample"("bucket");
CREATE INDEX "ModelCalibrationSample_disposition_idx" ON "ModelCalibrationSample"("disposition");
