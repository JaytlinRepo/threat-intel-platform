-- Dedupe tenant-scoped rows into one global row per (kind, indicatorType, indicatorValue, cacheKey).
DELETE FROM "VendorEnrichmentCache" a
USING "VendorEnrichmentCache" b
WHERE a.id <> b.id
  AND a.kind = b.kind
  AND a."indicatorType" = b."indicatorType"
  AND a."indicatorValue" = b."indicatorValue"
  AND a."cacheKey" = b."cacheKey"
  AND a."fetchedAt" < b."fetchedAt";

ALTER TABLE "VendorEnrichmentCache" DROP CONSTRAINT IF EXISTS "VendorEnrichmentCache_tenantId_fkey";
DROP INDEX IF EXISTS "VendorEnrichmentCache_tenantId_kind_indicatorType_indicatorValue_cacheKey_key";
DROP INDEX IF EXISTS "VendorEnrichmentCache_tenantId_kind_expiresAt_idx";

ALTER TABLE "VendorEnrichmentCache" RENAME COLUMN "tenantId" TO "lastFetchedByTenantId";

CREATE UNIQUE INDEX IF NOT EXISTS "VendorEnrichmentCache_kind_indicatorType_indicatorValue_cacheKey_key"
ON "VendorEnrichmentCache"("kind", "indicatorType", "indicatorValue", "cacheKey");

CREATE INDEX IF NOT EXISTS "VendorEnrichmentCache_kind_expiresAt_idx"
ON "VendorEnrichmentCache"("kind", "expiresAt");
