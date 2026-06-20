-- RLS for disposition records.

ALTER TABLE "Disposition" ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "Disposition";

CREATE POLICY tenant_isolation ON "Disposition" USING (
  "tenantId" = current_setting('app.tenant_id', true)
  OR current_setting('app.tenant_id', true) IS NULL
  OR current_setting('app.tenant_id', true) = ''
);
