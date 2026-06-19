-- Vendor enrichment cache (Azure Postgres / local Docker — same schema)
-- Apply with: npm run db:push  OR  npx prisma migrate deploy

CREATE TABLE IF NOT EXISTS "VendorEnrichmentCache" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "indicatorType" TEXT NOT NULL,
    "indicatorValue" TEXT NOT NULL,
    "cacheKey" TEXT NOT NULL DEFAULT 'default',
    "claims" JSONB NOT NULL DEFAULT '[]',
    "quotaUsedPct" DOUBLE PRECISION,
    "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VendorEnrichmentCache_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "VendorEnrichmentCache_tenantId_kind_indicatorType_indicatorValue_cacheKey_key"
ON "VendorEnrichmentCache"("tenantId", "kind", "indicatorType", "indicatorValue", "cacheKey");

CREATE INDEX IF NOT EXISTS "VendorEnrichmentCache_tenantId_kind_expiresAt_idx"
ON "VendorEnrichmentCache"("tenantId", "kind", "expiresAt");

ALTER TABLE "VendorEnrichmentCache" DROP CONSTRAINT IF EXISTS "VendorEnrichmentCache_tenantId_fkey";
ALTER TABLE "VendorEnrichmentCache" ADD CONSTRAINT "VendorEnrichmentCache_tenantId_fkey"
FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
