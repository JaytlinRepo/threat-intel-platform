import type { AuditEntry } from "@/lib/types";
import { defaultTenantId } from "@/lib/persistence/config";
import { BRAND_API_NAMESPACE } from "@/lib/brand";

/** Mirror audit entries to customer Log Analytics / Splunk HEC when configured. */
export async function mirrorAuditEntry(
  entry: AuditEntry,
  tenantId: string = defaultTenantId()
): Promise<void> {
  const hecUrl = process.env.AUDIT_MIRROR_HEC_URL?.trim();
  const hecToken = process.env.AUDIT_MIRROR_HEC_TOKEN?.trim();
  if (!hecUrl || !hecToken) return;

  const payload = {
    time: Math.floor(new Date(entry.at).getTime() / 1000),
    host: BRAND_API_NAMESPACE,
    source: `${BRAND_API_NAMESPACE}:audit`,
    sourcetype: `${BRAND_API_NAMESPACE}:audit:v1`,
    event: {
      tenantId,
      id: entry.id,
      at: entry.at,
      actorId: entry.actorId,
      actorKind: entry.actorKind,
      action: entry.action,
      resourceKind: entry.resourceKind,
      resourceId: entry.resourceId,
      justification: entry.justification,
    },
  };

  try {
    await fetch(hecUrl, {
      method: "POST",
      headers: {
        Authorization: `Splunk ${hecToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (err) {
    console.error("[audit-mirror] delivery failed", err);
  }
}
