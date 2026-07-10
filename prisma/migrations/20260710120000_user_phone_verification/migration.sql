-- Lookup signup: phone number + SMS verification alongside email.

ALTER TABLE "User" ADD COLUMN "phone" TEXT;
ALTER TABLE "User" ADD COLUMN "phoneVerifiedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");

CREATE TABLE "PhoneVerificationToken" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "attempts" INT NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PhoneVerificationToken_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PhoneVerificationToken_userId_idx" ON "PhoneVerificationToken"("userId");
CREATE INDEX "PhoneVerificationToken_tokenHash_idx" ON "PhoneVerificationToken"("tokenHash");

ALTER TABLE "PhoneVerificationToken"
  ADD CONSTRAINT "PhoneVerificationToken_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PhoneVerificationToken" ENABLE ROW LEVEL SECURITY;

CREATE POLICY user_phone_token_isolation ON "PhoneVerificationToken"
  USING (
    "userId" = current_setting('app.auth_user_id', true)
    OR nullif(current_setting('app.auth_phone_verify_hash', true), '') IS NOT NULL
      AND "tokenHash" = current_setting('app.auth_phone_verify_hash', true)
  )
  WITH CHECK ("userId" = current_setting('app.auth_user_id', true));
ALTER TABLE "PhoneVerificationToken" FORCE ROW LEVEL SECURITY;

-- Signup duplicate check under strict User RLS.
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
    OR (
      nullif(current_setting('app.auth_phone', true), '') IS NOT NULL
      AND phone = current_setting('app.auth_phone', true)
    )
  )
  WITH CHECK ("tenantId" = current_setting('app.tenant_id', true));
