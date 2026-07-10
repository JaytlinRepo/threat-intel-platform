-- Hold Lookup signups until email or phone verification completes.

CREATE TABLE "PendingLookupSignup" (
  "id" TEXT NOT NULL,
  "publicToken" TEXT NOT NULL,
  "fullName" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "passwordHash" TEXT NOT NULL,
  "selectedPlan" TEXT NOT NULL,
  "billingInterval" TEXT,
  "emailTokenHash" TEXT NOT NULL,
  "emailTokenExpiresAt" TIMESTAMP(3) NOT NULL,
  "phoneTokenHash" TEXT,
  "phoneTokenExpiresAt" TIMESTAMP(3),
  "phoneOtpAttempts" INT NOT NULL DEFAULT 0,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "completedAt" TIMESTAMP(3),
  "createdTenantId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PendingLookupSignup_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PendingLookupSignup_publicToken_key" ON "PendingLookupSignup"("publicToken");
CREATE UNIQUE INDEX "PendingLookupSignup_email_key" ON "PendingLookupSignup"("email");
CREATE UNIQUE INDEX "PendingLookupSignup_phone_key" ON "PendingLookupSignup"("phone");
CREATE INDEX "PendingLookupSignup_emailTokenHash_idx" ON "PendingLookupSignup"("emailTokenHash");
CREATE INDEX "PendingLookupSignup_expiresAt_idx" ON "PendingLookupSignup"("expiresAt");
