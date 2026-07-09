-- Lookup share links — public read-only report permalinks.
-- No RLS (mirrors LookupCommunityRemark): the unguessable token authorizes public
-- read; owner operations filter by tenantId + userId in the application layer.
-- snapshotJson is a frozen, sanitized IndicatorReport (no tenant identifiers).

CREATE TABLE "LookupShareLink" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "indicatorType" TEXT NOT NULL,
    "indicatorValue" TEXT NOT NULL,
    "tlp" TEXT NOT NULL,
    "snapshotJson" JSONB NOT NULL,
    "revoked" BOOLEAN NOT NULL DEFAULT false,
    "viewCount" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LookupShareLink_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "LookupShareLink_token_key" ON "LookupShareLink"("token");

CREATE INDEX "LookupShareLink_tenantId_userId_createdAt_idx"
    ON "LookupShareLink"("tenantId", "userId", "createdAt" DESC);

CREATE INDEX "LookupShareLink_sessionId_idx" ON "LookupShareLink"("sessionId");
