-- Tenant-scoped indicator intel brief cache (7-day TTL enforced in app layer).

CREATE TABLE "IndicatorBriefCache" (
    "tenantId" TEXT NOT NULL,
    "indicatorId" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IndicatorBriefCache_pkey" PRIMARY KEY ("tenantId","indicatorId")
);

CREATE INDEX "IndicatorBriefCache_expiresAt_idx" ON "IndicatorBriefCache"("expiresAt");

ALTER TABLE "IndicatorBriefCache" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "IndicatorBriefCache";
CREATE POLICY tenant_isolation ON "IndicatorBriefCache"
  USING ("tenantId" = current_setting('app.tenant_id', true))
  WITH CHECK ("tenantId" = current_setting('app.tenant_id', true));
ALTER TABLE "IndicatorBriefCache" FORCE ROW LEVEL SECURITY;
