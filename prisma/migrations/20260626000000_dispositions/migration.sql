-- Disposition records — closed-loop control outcomes per indicator.

CREATE TABLE "Disposition" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Disposition_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Disposition_tenantId_idx" ON "Disposition"("tenantId");

ALTER TABLE "Disposition" ADD CONSTRAINT "Disposition_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
