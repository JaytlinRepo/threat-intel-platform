-- PendingIndicatorEnrichment was created without RLS (20260721140000).
-- Other multi-tenant tables (Campaign, Workspace, …, IndicatorCveLink) already
-- received FORCE'd tenant_isolation in 20260630000003_production_multi_tenant.
-- Idempotent: safe if re-run.

ALTER TABLE "PendingIndicatorEnrichment" ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "PendingIndicatorEnrichment";
CREATE POLICY tenant_isolation ON "PendingIndicatorEnrichment"
  USING ("tenantId" = current_setting('app.tenant_id', true))
  WITH CHECK ("tenantId" = current_setting('app.tenant_id', true));

ALTER TABLE "PendingIndicatorEnrichment" FORCE ROW LEVEL SECURITY;
