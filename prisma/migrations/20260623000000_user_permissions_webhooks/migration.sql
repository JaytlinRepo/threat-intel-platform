-- User per-permission flags + service principals + webhooks

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "team" TEXT NOT NULL DEFAULT '';
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "canRead" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "canEdit" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "canSubmitIndicators" BOOLEAN NOT NULL DEFAULT false;

UPDATE "User" SET "canSubmitIndicators" = true WHERE "role" = 'admin';

CREATE TABLE IF NOT EXISTS "ServicePrincipal" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "lastUsedAt" TIMESTAMP(3),
    "lastUsedIp" TEXT,
    "secretRotatedAt" TIMESTAMP(3),
    "callsLast7d" INTEGER NOT NULL DEFAULT 0,
    "secretHash" TEXT,

    CONSTRAINT "ServicePrincipal_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "WebhookSubscription" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "events" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" TEXT NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" TEXT NOT NULL,
    "lastDeliveredAt" TIMESTAMP(3),
    "deliveriesLast24h" INTEGER NOT NULL DEFAULT 0,
    "failuresLast24h" INTEGER NOT NULL DEFAULT 0,
    "signingSecretHash" TEXT NOT NULL,

    CONSTRAINT "WebhookSubscription_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ServicePrincipal_tenantId_status_idx" ON "ServicePrincipal"("tenantId", "status");
CREATE INDEX IF NOT EXISTS "WebhookSubscription_tenantId_status_idx" ON "WebhookSubscription"("tenantId", "status");

ALTER TABLE "ServicePrincipal" DROP CONSTRAINT IF EXISTS "ServicePrincipal_tenantId_fkey";
ALTER TABLE "ServicePrincipal" ADD CONSTRAINT "ServicePrincipal_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "WebhookSubscription" DROP CONSTRAINT IF EXISTS "WebhookSubscription_tenantId_fkey";
ALTER TABLE "WebhookSubscription" ADD CONSTRAINT "WebhookSubscription_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
