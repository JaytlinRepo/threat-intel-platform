-- CreateTable
CREATE TABLE "LookupMcpServer" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "authHeaderName" TEXT,
    "authCiphertext" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "toolsJson" JSONB,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LookupMcpServer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LookupMcpServer_tenantId_userId_createdAt_idx" ON "LookupMcpServer"("tenantId", "userId", "createdAt" DESC);
