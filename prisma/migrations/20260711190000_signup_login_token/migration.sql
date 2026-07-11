-- One-time post-verify login handoff — replaces storing the password in sessionStorage.
ALTER TABLE "PendingLookupSignup" ADD COLUMN "loginTokenHash" TEXT;
ALTER TABLE "PendingLookupSignup" ADD COLUMN "loginTokenExpiresAt" TIMESTAMP(3);

CREATE INDEX "PendingLookupSignup_loginTokenHash_idx" ON "PendingLookupSignup"("loginTokenHash");
