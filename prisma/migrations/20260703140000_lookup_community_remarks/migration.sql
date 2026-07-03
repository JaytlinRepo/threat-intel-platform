-- Cross-tenant Lookup community remarks — shared indicator notes from all Lookup users.
-- No RLS (mirrors IdeBriefCache / VendorEnrichmentCache).

CREATE TABLE "LookupCommunityRemark" (
    "id" TEXT NOT NULL,
    "indicatorType" TEXT NOT NULL,
    "normalizedValue" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "authorName" TEXT NOT NULL,
    "remarkKind" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "observedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LookupCommunityRemark_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "LookupCommunityRemark_indicatorType_normalizedValue_createdAt_idx"
    ON "LookupCommunityRemark"("indicatorType", "normalizedValue", "createdAt" DESC);

CREATE INDEX "LookupCommunityRemark_userId_indicatorType_normalizedValue_crea_idx"
    ON "LookupCommunityRemark"("userId", "indicatorType", "normalizedValue", "createdAt" DESC);
