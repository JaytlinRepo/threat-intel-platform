-- Per-user gate for enterprise demo personas when global DEMO_LOGIN_ENABLED=0.
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "canAccessDemoLogin" BOOLEAN NOT NULL DEFAULT false;
