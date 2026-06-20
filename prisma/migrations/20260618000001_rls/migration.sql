-- Row-level security — defense in depth when app.tenant_id is set per session.
-- Application code sets: SET LOCAL app.tenant_id = '<tenantId>' via Prisma middleware.

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'User', 'Indicator', 'Evidence', 'Case', 'Integration',
    'PlatformEvent', 'AuditEntry', 'PersonalApiKey', 'IntegrationSecret',
    'ServicePrincipal', 'WebhookSubscription', 'SavedSearch', 'Watchlist',
    'ThreatGroup', 'Source', 'IntelligenceRequirement', 'Disposition'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (
        "tenantId" = current_setting(''app.tenant_id'', true)
        OR current_setting(''app.tenant_id'', true) IS NULL
        OR current_setting(''app.tenant_id'', true) = ''''
      )',
      tbl
    );
  END LOOP;
END $$;
