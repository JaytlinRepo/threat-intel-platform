-- Persist client IP on audit entries for SOC 2 / FedRAMP accountability (AU-3).
ALTER TABLE "AuditEntry" ADD COLUMN IF NOT EXISTS "sourceIp" TEXT;
