-- Evidence immutability (append-only) + Indicator soft-delete + SourceHistory.
-- Decisions: Restrict evidence→indicator FK; allow evidence DELETE only when
-- session var app.allow_evidence_purge=on (tenant replace/offboard); allow
-- UPDATE only to set retractedAt/retractedBy once.

-- Indicator soft-delete
ALTER TABLE "Indicator" ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3);
CREATE INDEX IF NOT EXISTS "Indicator_tenantId_deletedAt_idx" ON "Indicator"("tenantId", "deletedAt");

-- Evidence retraction columns + as-of index
ALTER TABLE "Evidence" ADD COLUMN IF NOT EXISTS "retractedAt" TIMESTAMP(3);
ALTER TABLE "Evidence" ADD COLUMN IF NOT EXISTS "retractedBy" TEXT;
CREATE INDEX IF NOT EXISTS "Evidence_tenantId_subjectId_assertedAt_idx"
  ON "Evidence"("tenantId", "subjectId", "assertedAt");

-- Preserve evidence when an indicator row would be hard-deleted
ALTER TABLE "Evidence" DROP CONSTRAINT IF EXISTS "Evidence_subjectId_fkey";
ALTER TABLE "Evidence" ADD CONSTRAINT "Evidence_subjectId_fkey"
  FOREIGN KEY ("subjectId") REFERENCES "Indicator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- SourceHistory catalog snapshots
CREATE TABLE IF NOT EXISTS "SourceHistory" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "effectiveFrom" TIMESTAMP(3) NOT NULL,
    "reason" TEXT,
    "changedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SourceHistory_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "SourceHistory_tenantId_sourceId_effectiveFrom_idx"
  ON "SourceHistory"("tenantId", "sourceId", "effectiveFrom");

ALTER TABLE "SourceHistory" DROP CONSTRAINT IF EXISTS "SourceHistory_tenantId_fkey";
ALTER TABLE "SourceHistory" ADD CONSTRAINT "SourceHistory_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SourceHistory" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "SourceHistory";
CREATE POLICY tenant_isolation ON "SourceHistory"
  USING ("tenantId" = current_setting('app.tenant_id', true))
  WITH CHECK ("tenantId" = current_setting('app.tenant_id', true));
ALTER TABLE "SourceHistory" FORCE ROW LEVEL SECURITY;

-- Backfill: one seed snapshot per existing Source so as-of resolves before first change
INSERT INTO "SourceHistory" ("id", "tenantId", "sourceId", "payload", "effectiveFrom", "reason", "changedBy", "createdAt")
SELECT
  'sh_seed_' || s."id",
  s."tenantId",
  s."id",
  s."payload",
  s."createdAt",
  'seed',
  NULL,
  CURRENT_TIMESTAMP
FROM "Source" s
WHERE NOT EXISTS (
  SELECT 1 FROM "SourceHistory" h
  WHERE h."tenantId" = s."tenantId" AND h."sourceId" = s."id" AND h."reason" = 'seed'
);

-- Immutability triggers
CREATE OR REPLACE FUNCTION prevent_evidence_mutation()
RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF current_setting('app.allow_evidence_purge', true) = 'on' THEN
      RETURN OLD;
    END IF;
    RAISE EXCEPTION 'Evidence is append-only: DELETE not allowed (set app.allow_evidence_purge=on for tenant purge)';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    -- Retraction only: stamp retractedAt/retractedBy once; claim body immutable.
    IF OLD."retractedAt" IS NULL
       AND NEW."retractedAt" IS NOT NULL
       AND NEW."id" IS NOT DISTINCT FROM OLD."id"
       AND NEW."tenantId" IS NOT DISTINCT FROM OLD."tenantId"
       AND NEW."subjectId" IS NOT DISTINCT FROM OLD."subjectId"
       AND NEW."subjectKind" IS NOT DISTINCT FROM OLD."subjectKind"
       AND NEW."claimType" IS NOT DISTINCT FROM OLD."claimType"
       AND NEW."claimValue" IS NOT DISTINCT FROM OLD."claimValue"
       AND NEW."sourceId" IS NOT DISTINCT FROM OLD."sourceId"
       AND NEW."sourceConfidence" IS NOT DISTINCT FROM OLD."sourceConfidence"
       AND NEW."observedAt" IS NOT DISTINCT FROM OLD."observedAt"
       AND NEW."assertedAt" IS NOT DISTINCT FROM OLD."assertedAt"
       AND NEW."validUntil" IS NOT DISTINCT FROM OLD."validUntil"
       AND NEW."supersedes" IS NOT DISTINCT FROM OLD."supersedes"
       AND NEW."isTransitive" IS NOT DISTINCT FROM OLD."isTransitive"
       AND NEW."bridgingEntityId" IS NOT DISTINCT FROM OLD."bridgingEntityId"
       AND NEW."rawArtifactRef" IS NOT DISTINCT FROM OLD."rawArtifactRef"
       AND NEW."chainOfCustody" IS NOT DISTINCT FROM OLD."chainOfCustody"
       AND NEW."signal" IS NOT DISTINCT FROM OLD."signal"
       AND NEW."createdAt" IS NOT DISTINCT FROM OLD."createdAt"
    THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'Evidence is append-only: UPDATE not allowed (retraction fields only)';
  END IF;

  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS evidence_immutable_update ON "Evidence";
CREATE TRIGGER evidence_immutable_update
  BEFORE UPDATE ON "Evidence"
  FOR EACH ROW EXECUTE FUNCTION prevent_evidence_mutation();

DROP TRIGGER IF EXISTS evidence_immutable_delete ON "Evidence";
CREATE TRIGGER evidence_immutable_delete
  BEFORE DELETE ON "Evidence"
  FOR EACH ROW EXECUTE FUNCTION prevent_evidence_mutation();
