-- Saved searches: personal vs team scope (#3)
ALTER TABLE "SavedSearch" ADD COLUMN IF NOT EXISTS "scope" TEXT NOT NULL DEFAULT 'personal';

-- Watchlists: query-based monitoring, scope, and alert acknowledgement (#3)
ALTER TABLE "Watchlist" ADD COLUMN IF NOT EXISTS "scope" TEXT NOT NULL DEFAULT 'personal';
ALTER TABLE "Watchlist" ADD COLUMN IF NOT EXISTS "naturalLanguage" TEXT;
ALTER TABLE "Watchlist" ADD COLUMN IF NOT EXISTS "query" JSONB;
ALTER TABLE "Watchlist" ADD COLUMN IF NOT EXISTS "savedSearchId" TEXT;
ALTER TABLE "Watchlist" ADD COLUMN IF NOT EXISTS "matchThresholdScore" INTEGER;
ALTER TABLE "Watchlist" ADD COLUMN IF NOT EXISTS "lastAcknowledgedAt" TIMESTAMP(3);
