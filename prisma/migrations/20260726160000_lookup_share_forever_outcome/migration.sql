-- Lookup permalinks never expire (null expiresAt). Existing active links
-- are cleared so they match the forever policy; revoked rows keep history.
ALTER TABLE "LookupShareLink" ALTER COLUMN "expiresAt" DROP NOT NULL;
UPDATE "LookupShareLink" SET "expiresAt" = NULL WHERE "revoked" = false;

-- Private per-session outcome capture ("what did this turn out to be?").
ALTER TABLE "LookupSession" ADD COLUMN IF NOT EXISTS "analystOutcome" TEXT;
