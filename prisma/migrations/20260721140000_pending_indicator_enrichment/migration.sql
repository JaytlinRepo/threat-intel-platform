-- Post-ingest auto-enrichment outbox (drained by pending-indicator-enrichment cron).

CREATE TABLE IF NOT EXISTS "PendingIndicatorEnrichment" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "indicatorId" TEXT NOT NULL,
    "reason" TEXT NOT NULL DEFAULT 'feed_ingest',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PendingIndicatorEnrichment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "PendingIndicatorEnrichment_tenantId_indicatorId_key"
  ON "PendingIndicatorEnrichment"("tenantId", "indicatorId");

CREATE INDEX IF NOT EXISTS "PendingIndicatorEnrichment_nextAttemptAt_attempts_idx"
  ON "PendingIndicatorEnrichment"("nextAttemptAt", "attempts");

CREATE INDEX IF NOT EXISTS "PendingIndicatorEnrichment_tenantId_idx"
  ON "PendingIndicatorEnrichment"("tenantId");

ALTER TABLE "PendingIndicatorEnrichment"
  DROP CONSTRAINT IF EXISTS "PendingIndicatorEnrichment_tenantId_fkey";

ALTER TABLE "PendingIndicatorEnrichment"
  ADD CONSTRAINT "PendingIndicatorEnrichment_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
