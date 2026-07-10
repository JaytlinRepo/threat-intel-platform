import { NextResponse } from "next/server";
import { getSessionAuth } from "@/lib/auth/resolve-tenant";
import { legalAcceptanceRequired } from "@/lib/legal/acceptance-policy";
import {
  getLegalAcceptanceStatus,
  isValidLegalDocumentId,
} from "@/lib/legal/acceptance-status";
import { legalDocumentMeta } from "@/lib/legal/catalog";
import { isPersistenceEnabled } from "@/lib/persistence/config";
import { appendAuditEntry } from "@/lib/persistence/repositories/audit-events";
import {
  isTenantAdmin,
  recordTenantLegalAcceptance,
  recordUserLegalAcceptance,
} from "@/lib/persistence/repositories/legal-acceptance";
import { withTenantContext } from "@/lib/db/tenant-context";

function clientIp(request: Request): string | undefined {
  return (
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    undefined
  );
}

export async function POST(request: Request) {
  const session = await getSessionAuth();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!legalAcceptanceRequired()) {
    return NextResponse.json({ ok: true, skipped: true, pending: [] });
  }

  let body: { documentIds?: string[] };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const ids = body.documentIds?.filter(isValidLegalDocumentId) ?? [];
  if (ids.length === 0) {
    return NextResponse.json({ error: "documentIds required" }, { status: 400 });
  }

  const status = await getLegalAcceptanceStatus({
    tenantId: session.tenantId,
    userId: session.userId,
    role: session.role,
  });

  const pendingIds = new Set(status.pending.map((doc) => doc.id));
  for (const id of ids) {
    if (!pendingIds.has(id)) {
      return NextResponse.json({ error: `Document not pending acceptance: ${id}` }, { status: 400 });
    }
    const meta = legalDocumentMeta(id)!;
    if (meta.audience === "tenant_admin" && !isTenantAdmin(session.role)) {
      return NextResponse.json({ error: "Tenant admin required for DPA acceptance" }, { status: 403 });
    }
  }

  const ip = clientIp(request);

  if (isPersistenceEnabled()) {
    await withTenantContext(session.tenantId, async () => {
      for (const id of ids) {
        const meta = legalDocumentMeta(id)!;
        if (meta.audience === "tenant_admin") {
          await recordTenantLegalAcceptance({
            tenantId: session.tenantId,
            acceptedByUserId: session.userId,
            documentId: id,
            documentVersion: meta.version,
            sourceIp: ip,
          });
        } else {
          await recordUserLegalAcceptance({
            tenantId: session.tenantId,
            userId: session.userId,
            documentId: id,
            documentVersion: meta.version,
            sourceIp: ip,
          });
        }

        await appendAuditEntry(
          { tenantId: session.tenantId, actorId: session.userId },
          {
            id: `audit_legal_${id}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            at: new Date().toISOString(),
            actorId: session.userId,
            actorKind: "user",
            action: "legal.accept",
            resourceKind: "legal_document",
            resourceId: `${id}@${meta.version}`,
            justification: `Accepted ${meta.title}`,
            sourceIp: ip,
          }
        );
      }
    });
  }

  const updated = await getLegalAcceptanceStatus({
    tenantId: session.tenantId,
    userId: session.userId,
    role: session.role,
  });

  if (isPersistenceEnabled()) {
    const stillPending = updated.pending.filter((doc) => ids.includes(doc.id));
    if (stillPending.length > 0) {
      return NextResponse.json(
        {
          error: "Acceptance did not persist",
          pending: updated.pending,
        },
        { status: 500 }
      );
    }
  }

  return NextResponse.json({
    ok: true,
    clientStorage: updated.clientStorage === true,
    pending: updated.pending,
  });
}
