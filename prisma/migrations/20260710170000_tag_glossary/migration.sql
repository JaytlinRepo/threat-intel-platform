-- Platform-wide tag glossary — curated taxonomy explanations for quick lookup.
-- Cross-tenant reference data (no RLS), mirrors IdeBriefCache / VendorEnrichmentCache.

CREATE TABLE "TagGlossary" (
    "tag" TEXT NOT NULL,
    "label" TEXT,
    "origin" TEXT NOT NULL,
    "category" TEXT,
    "description" TEXT NOT NULL,
    "referenceUrl" TEXT,
    "referenceLabel" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TagGlossary_pkey" PRIMARY KEY ("tag")
);

CREATE INDEX "TagGlossary_origin_idx" ON "TagGlossary"("origin");
CREATE INDEX "TagGlossary_category_idx" ON "TagGlossary"("category");
