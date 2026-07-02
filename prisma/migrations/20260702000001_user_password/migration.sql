-- Local password sign-in: scrypt hash column on User (null = SSO-only user).
ALTER TABLE "User" ADD COLUMN "passwordHash" TEXT;
