-- Production multi-tenant tables: workspaces, partner observations, campaigns, CVE intel.
-- Strict RLS on all new tenant-scoped tables; tighten TenantAsset policies.

-- Workspaces (partner / business-unit segregation within a tenant)
CREATE TABLE "Workspace" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Workspace_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Workspace_tenantId_id_key" ON "Workspace"("tenantId", "id");
CREATE UNIQUE INDEX "Workspace_tenantId_slug_key" ON "Workspace"("tenantId", "slug");
CREATE INDEX "Workspace_tenantId_active_idx" ON "Workspace"("tenantId", "active");

ALTER TABLE "Workspace" ADD CONSTRAINT "Workspace_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Workspace observations (per-partner indicator encounter telemetry)
CREATE TABLE "WorkspaceObservation" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "indicatorType" TEXT NOT NULL,
    "indicatorValue" TEXT NOT NULL,
    "observed" BOOLEAN NOT NULL DEFAULT false,
    "encounterCount" INTEGER NOT NULL DEFAULT 0,
    "firstObservedAt" TIMESTAMP(3),
    "lastObservedAt" TIMESTAMP(3),
    "dispositionOutcome" TEXT,
    "integrationId" TEXT NOT NULL DEFAULT '',
    "sourceId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkspaceObservation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "WorkspaceObservation_tenantId_workspaceId_indicatorType_indicatorValue_integrationId_key"
  ON "WorkspaceObservation"("tenantId", "workspaceId", "indicatorType", "indicatorValue", "integrationId");
CREATE INDEX "WorkspaceObservation_tenantId_workspaceId_idx" ON "WorkspaceObservation"("tenantId", "workspaceId");
CREATE INDEX "WorkspaceObservation_tenantId_indicatorType_indicatorValue_idx"
  ON "WorkspaceObservation"("tenantId", "indicatorType", "indicatorValue");

ALTER TABLE "WorkspaceObservation" ADD CONSTRAINT "WorkspaceObservation_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WorkspaceObservation" ADD CONSTRAINT "WorkspaceObservation_tenantId_workspaceId_fkey"
  FOREIGN KEY ("tenantId", "workspaceId") REFERENCES "Workspace"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Campaigns
CREATE TABLE "Campaign" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Campaign_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Campaign_tenantId_idx" ON "Campaign"("tenantId");

ALTER TABLE "Campaign" ADD CONSTRAINT "Campaign_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Vulnerabilities (tenant-tracked CVEs)
CREATE TABLE "Vulnerability" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Vulnerability_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Vulnerability_tenantId_idx" ON "Vulnerability"("tenantId");

ALTER TABLE "Vulnerability" ADD CONSTRAINT "Vulnerability_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Indicator ↔ CVE links
CREATE TABLE "IndicatorCveLink" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IndicatorCveLink_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "IndicatorCveLink_tenantId_idx" ON "IndicatorCveLink"("tenantId");

ALTER TABLE "IndicatorCveLink" ADD CONSTRAINT "IndicatorCveLink_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Analyst workspace assignment lookups
CREATE INDEX IF NOT EXISTS "User_tenantId_workspaceId_idx" ON "User"("tenantId", "workspaceId");

-- Strict RLS on new tables + TenantAsset (missed in rls_strict batch)
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'Workspace', 'WorkspaceObservation', 'Campaign', 'Vulnerability', 'IndicatorCveLink', 'TenantAsset'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I
        USING ("tenantId" = current_setting(''app.tenant_id'', true))
        WITH CHECK ("tenantId" = current_setting(''app.tenant_id'', true))',
      tbl
    );
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
  END LOOP;
END $$;
