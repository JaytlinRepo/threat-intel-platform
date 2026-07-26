-- OEM durable stores: verdicts, batches, idempotency, unique-observable meter.
CREATE TABLE "OemVerdict" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "observableKey" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "score" INTEGER NOT NULL,
    "engineVersion" TEXT NOT NULL,
    "computedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "OemVerdict_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OemBatchJob" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "items" JSONB NOT NULL,
    "results" JSONB,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),
    CONSTRAINT "OemBatchJob_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OemIdempotencyKey" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "status" INTEGER NOT NULL,
    "body" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OemIdempotencyKey_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OemUniqueObservable" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "periodKey" TEXT NOT NULL,
    "observableKey" TEXT NOT NULL,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OemUniqueObservable_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OemVerdict_tenantId_observableKey_key" ON "OemVerdict"("tenantId", "observableKey");
CREATE INDEX "OemVerdict_tenantId_createdAt_idx" ON "OemVerdict"("tenantId", "createdAt");
CREATE INDEX "OemBatchJob_tenantId_createdAt_idx" ON "OemBatchJob"("tenantId", "createdAt");
CREATE UNIQUE INDEX "OemIdempotencyKey_tenantId_key_key" ON "OemIdempotencyKey"("tenantId", "key");
CREATE INDEX "OemIdempotencyKey_tenantId_createdAt_idx" ON "OemIdempotencyKey"("tenantId", "createdAt");
CREATE UNIQUE INDEX "OemUniqueObservable_tenantId_periodKey_observableKey_key" ON "OemUniqueObservable"("tenantId", "periodKey", "observableKey");
CREATE INDEX "OemUniqueObservable_tenantId_periodKey_idx" ON "OemUniqueObservable"("tenantId", "periodKey");

ALTER TABLE "OemVerdict" ADD CONSTRAINT "OemVerdict_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OemBatchJob" ADD CONSTRAINT "OemBatchJob_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OemIdempotencyKey" ADD CONSTRAINT "OemIdempotencyKey_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OemUniqueObservable" ADD CONSTRAINT "OemUniqueObservable_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "OemVerdict" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "OemVerdict"
  AS PERMISSIVE FOR ALL TO PUBLIC
  USING ("tenantId" = current_setting('app.tenant_id', true))
  WITH CHECK ("tenantId" = current_setting('app.tenant_id', true));

ALTER TABLE "OemBatchJob" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "OemBatchJob"
  AS PERMISSIVE FOR ALL TO PUBLIC
  USING ("tenantId" = current_setting('app.tenant_id', true))
  WITH CHECK ("tenantId" = current_setting('app.tenant_id', true));

ALTER TABLE "OemIdempotencyKey" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "OemIdempotencyKey"
  AS PERMISSIVE FOR ALL TO PUBLIC
  USING ("tenantId" = current_setting('app.tenant_id', true))
  WITH CHECK ("tenantId" = current_setting('app.tenant_id', true));

ALTER TABLE "OemUniqueObservable" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "OemUniqueObservable"
  AS PERMISSIVE FOR ALL TO PUBLIC
  USING ("tenantId" = current_setting('app.tenant_id', true))
  WITH CHECK ("tenantId" = current_setting('app.tenant_id', true));
