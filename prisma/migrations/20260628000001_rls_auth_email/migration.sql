-- Allow email-based login lookup under strict User RLS (Entra SSO).

DROP POLICY IF EXISTS user_tenant_isolation ON "User";
CREATE POLICY user_tenant_isolation ON "User"
  USING (
    "tenantId" = current_setting('app.tenant_id', true)
    OR (
      nullif(current_setting('app.auth_user_id', true), '') IS NOT NULL
      AND id = current_setting('app.auth_user_id', true)
    )
    OR (
      nullif(current_setting('app.auth_email', true), '') IS NOT NULL
      AND lower(email) = lower(current_setting('app.auth_email', true))
    )
  )
  WITH CHECK ("tenantId" = current_setting('app.tenant_id', true));

DROP POLICY IF EXISTS tenant_isolation ON "PersonalApiKey";
CREATE POLICY tenant_isolation ON "PersonalApiKey"
  USING (
    "tenantId" = current_setting('app.tenant_id', true)
    OR (
      nullif(current_setting('app.auth_api_key_hash', true), '') IS NOT NULL
      AND "secretHash" = current_setting('app.auth_api_key_hash', true)
    )
  )
  WITH CHECK ("tenantId" = current_setting('app.tenant_id', true));
