-- Tenant asset inventory — organizational context layer (CMDB / cloud asset ingest).

CREATE TABLE "TenantAsset" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "exposure" TEXT NOT NULL,
    "criticality" TEXT NOT NULL,
    "businessService" TEXT NOT NULL,
    "matchKeys" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "externalSource" TEXT,
    "externalId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TenantAsset_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TenantAsset_tenantId_id_key" ON "TenantAsset"("tenantId", "id");
CREATE INDEX "TenantAsset_tenantId_idx" ON "TenantAsset"("tenantId");

ALTER TABLE "TenantAsset" ADD CONSTRAINT "TenantAsset_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TenantAsset" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "TenantAsset"
  USING ("tenantId" = current_setting('app.tenant_id', true));
