-- Hot-path read indexes (cost/perf pass — no shape changes to Indicator/Evidence/UsageEvent).

-- CreateIndex
CREATE INDEX "Indicator_tenantId_createdAt_idx" ON "Indicator"("tenantId", "createdAt");

-- CreateIndex
CREATE INDEX "Evidence_tenantId_assertedAt_idx" ON "Evidence"("tenantId", "assertedAt");

-- CreateIndex
CREATE INDEX "UsageEvent_tenantId_userId_createdAt_idx" ON "UsageEvent"("tenantId", "userId", "createdAt");

-- Promote IndicatorCveLink.cveId out of the payload JSON blob so "indicators
-- linked to this CVE" filters can use a real index instead of an unindexed
-- JSON path scan (see lib/ide/cve-dossier.ts loadLinkedIndicatorsFromDb).

-- AlterTable
ALTER TABLE "IndicatorCveLink" ADD COLUMN "cveId" TEXT;

-- Backfill from the existing payload shape ({ ..., cveId: "CVE-2024-..." }).
UPDATE "IndicatorCveLink" SET "cveId" = "payload"->>'cveId' WHERE "cveId" IS NULL;

-- Every row is expected to carry a cveId (IndicatorCveLink.cveId is required
-- in the domain type) — enforce NOT NULL now that existing rows are backfilled.
ALTER TABLE "IndicatorCveLink" ALTER COLUMN "cveId" SET NOT NULL;

-- CreateIndex
CREATE INDEX "IndicatorCveLink_tenantId_cveId_idx" ON "IndicatorCveLink"("tenantId", "cveId");
