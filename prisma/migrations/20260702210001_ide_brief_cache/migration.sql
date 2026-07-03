-- Shared Analyst IDE brief cache — cross-tenant, no RLS (mirrors VendorEnrichmentCache).
-- IDE briefs are synthesized from public vendor enrichment only.

CREATE TABLE "IdeBriefCache" (
    "indicatorType" TEXT NOT NULL,
    "indicatorValue" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "lastFetchedByTenantId" TEXT,
    CONSTRAINT "IdeBriefCache_pkey" PRIMARY KEY ("indicatorType","indicatorValue")
);

CREATE INDEX "IdeBriefCache_expiresAt_idx" ON "IdeBriefCache"("expiresAt");
