-- Strict tenant RLS — no NULL/empty app.tenant_id bypass; FORCE applies policies to table owner.
-- Apply in production after app code sets app.tenant_id (and app.auth_user_id for user lookup).

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'Indicator', 'Evidence', 'Case', 'Integration',
    'PlatformEvent', 'AuditEntry', 'PersonalApiKey', 'IntegrationSecret',
    'ServicePrincipal', 'WebhookSubscription', 'SavedSearch', 'Watchlist',
    'ThreatGroup', 'Source', 'IntelligenceRequirement', 'Disposition'
  ]
  LOOP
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

DROP POLICY IF EXISTS tenant_isolation ON "User";
CREATE POLICY user_tenant_isolation ON "User"
  USING (
    "tenantId" = current_setting('app.tenant_id', true)
    OR (
      nullif(current_setting('app.auth_user_id', true), '''') IS NOT NULL
      AND id = current_setting('app.auth_user_id', true)
    )
  )
  WITH CHECK ("tenantId" = current_setting('app.tenant_id', true));
ALTER TABLE "User" FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "Tenant";
CREATE POLICY tenant_registry_select ON "Tenant" FOR SELECT USING (true);
CREATE POLICY tenant_registry_insert ON "Tenant" FOR INSERT
  WITH CHECK (id = current_setting('app.tenant_id', true));
CREATE POLICY tenant_registry_update ON "Tenant" FOR UPDATE
  USING (id = current_setting('app.tenant_id', true))
  WITH CHECK (id = current_setting('app.tenant_id', true));
ALTER TABLE "Tenant" FORCE ROW LEVEL SECURITY;
