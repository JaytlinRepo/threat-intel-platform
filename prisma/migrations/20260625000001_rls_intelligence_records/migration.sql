-- RLS for intelligence record tables.

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['ThreatGroup', 'Source', 'IntelligenceRequirement']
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
