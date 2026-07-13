-- Lookup first-party product analytics (sessions + events). Tenant-scoped RLS.
CREATE TABLE "LookupAnalyticsSession" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "endReason" TEXT,
    "userAgent" TEXT,
    "pathStart" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LookupAnalyticsSession_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LookupAnalyticsEvent" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "path" TEXT,
    "target" TEXT,
    "metadata" JSONB,
    "clientAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LookupAnalyticsEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "LookupAnalyticsSession_tenantId_userId_startedAt_idx"
  ON "LookupAnalyticsSession"("tenantId", "userId", "startedAt");
CREATE INDEX "LookupAnalyticsSession_tenantId_endedAt_idx"
  ON "LookupAnalyticsSession"("tenantId", "endedAt");

CREATE INDEX "LookupAnalyticsEvent_tenantId_userId_createdAt_idx"
  ON "LookupAnalyticsEvent"("tenantId", "userId", "createdAt");
CREATE INDEX "LookupAnalyticsEvent_sessionId_createdAt_idx"
  ON "LookupAnalyticsEvent"("sessionId", "createdAt");
CREATE INDEX "LookupAnalyticsEvent_tenantId_kind_createdAt_idx"
  ON "LookupAnalyticsEvent"("tenantId", "kind", "createdAt");

ALTER TABLE "LookupAnalyticsSession"
  ADD CONSTRAINT "LookupAnalyticsSession_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LookupAnalyticsSession"
  ADD CONSTRAINT "LookupAnalyticsSession_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "LookupAnalyticsEvent"
  ADD CONSTRAINT "LookupAnalyticsEvent_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LookupAnalyticsEvent"
  ADD CONSTRAINT "LookupAnalyticsEvent_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LookupAnalyticsEvent"
  ADD CONSTRAINT "LookupAnalyticsEvent_sessionId_fkey"
  FOREIGN KEY ("sessionId") REFERENCES "LookupAnalyticsSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "LookupAnalyticsSession" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "LookupAnalyticsSession"
  USING ("tenantId" = current_setting('app.tenant_id', true))
  WITH CHECK ("tenantId" = current_setting('app.tenant_id', true));
ALTER TABLE "LookupAnalyticsSession" FORCE ROW LEVEL SECURITY;

ALTER TABLE "LookupAnalyticsEvent" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "LookupAnalyticsEvent"
  USING ("tenantId" = current_setting('app.tenant_id', true))
  WITH CHECK ("tenantId" = current_setting('app.tenant_id', true));
ALTER TABLE "LookupAnalyticsEvent" FORCE ROW LEVEL SECURITY;
