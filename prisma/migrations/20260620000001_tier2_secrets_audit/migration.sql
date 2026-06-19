-- CreateTable
CREATE TABLE IF NOT EXISTS "IntegrationSecret" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "fieldKey" TEXT NOT NULL,
    "ciphertext" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IntegrationSecret_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "IntegrationSecret_tenantId_scope_fieldKey_key"
ON "IntegrationSecret"("tenantId", "scope", "fieldKey");

CREATE INDEX IF NOT EXISTS "IntegrationSecret_tenantId_scope_idx"
ON "IntegrationSecret"("tenantId", "scope");

ALTER TABLE "IntegrationSecret" DROP CONSTRAINT IF EXISTS "IntegrationSecret_tenantId_fkey";
ALTER TABLE "IntegrationSecret" ADD CONSTRAINT "IntegrationSecret_tenantId_fkey"
FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Audit entries are append-only (immutable backend).
CREATE OR REPLACE FUNCTION prevent_audit_entry_mutation()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'AuditEntry rows are append-only';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS audit_entry_immutable ON "AuditEntry";
CREATE TRIGGER audit_entry_immutable
BEFORE UPDATE OR DELETE ON "AuditEntry"
FOR EACH ROW EXECUTE FUNCTION prevent_audit_entry_mutation();
