-- CreateTable
CREATE TABLE "IndicatorReportShareLink" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "indicatorId" TEXT NOT NULL,
    "indicatorType" TEXT NOT NULL,
    "indicatorValue" TEXT NOT NULL,
    "tlp" TEXT NOT NULL,
    "snapshotJson" JSONB NOT NULL,
    "revoked" BOOLEAN NOT NULL DEFAULT false,
    "viewCount" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IndicatorReportShareLink_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "IndicatorReportShareLink_token_key" ON "IndicatorReportShareLink"("token");

-- CreateIndex
CREATE INDEX "IndicatorReportShareLink_tenantId_userId_createdAt_idx" ON "IndicatorReportShareLink"("tenantId", "userId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "IndicatorReportShareLink_indicatorId_idx" ON "IndicatorReportShareLink"("indicatorId");
