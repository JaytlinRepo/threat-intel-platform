-- Password reset requests (email link or SMS code) before password is changed.

CREATE TABLE "PasswordResetRequest" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "publicToken" TEXT NOT NULL,
  "channel" TEXT NOT NULL,
  "emailTokenHash" TEXT,
  "emailTokenExpiresAt" TIMESTAMP(3),
  "phoneTokenHash" TEXT,
  "phoneTokenExpiresAt" TIMESTAMP(3),
  "phoneOtpAttempts" INT NOT NULL DEFAULT 0,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PasswordResetRequest_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PasswordResetRequest_userId_key" ON "PasswordResetRequest"("userId");
CREATE UNIQUE INDEX "PasswordResetRequest_publicToken_key" ON "PasswordResetRequest"("publicToken");
CREATE INDEX "PasswordResetRequest_emailTokenHash_idx" ON "PasswordResetRequest"("emailTokenHash");
CREATE INDEX "PasswordResetRequest_expiresAt_idx" ON "PasswordResetRequest"("expiresAt");
