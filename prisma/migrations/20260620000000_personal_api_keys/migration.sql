-- CreateTable
CREATE TABLE IF NOT EXISTS "PersonalApiKey" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "prefix" TEXT NOT NULL,
    "secretHash" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),
    "lastUsedAt" TIMESTAMP(3),
    "lastUsedIp" TEXT,

    CONSTRAINT "PersonalApiKey_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "PersonalApiKey_tenantId_userId_status_idx"
ON "PersonalApiKey"("tenantId", "userId", "status");

CREATE INDEX IF NOT EXISTS "PersonalApiKey_secretHash_idx"
ON "PersonalApiKey"("secretHash");

ALTER TABLE "PersonalApiKey" DROP CONSTRAINT IF EXISTS "PersonalApiKey_tenantId_fkey";
ALTER TABLE "PersonalApiKey" ADD CONSTRAINT "PersonalApiKey_tenantId_fkey"
FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
