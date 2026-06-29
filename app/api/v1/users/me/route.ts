import { NextResponse } from "next/server";
import { getSessionAuth } from "@/lib/auth/resolve-tenant";
import { resolveApiAuth } from "@/lib/api/resolve-auth";
import { getDb } from "@/lib/db/transaction-context";
import { withTenantContext } from "@/lib/db/tenant-context";
import { toUser } from "@/lib/persistence/mappers";
import { listPersonalApiKeysForUser } from "@/lib/persistence/repositories/personal-api-keys";

/** GDPR Art. 15 / CCPA — export the authenticated user's personal data. */
export async function GET(request: Request) {
  const session = await getSessionAuth();
  if (session) {
    return exportForUser(session.tenantId, session.userId);
  }

  const auth = await resolveApiAuth(request, "settings.read");
  if (auth instanceof NextResponse) return auth;
  return exportForUser(auth.tenantId, auth.userId);
}

async function exportForUser(tenantId: string, userId: string) {
  return withTenantContext(tenantId, async () => {
    const row = await getDb().user.findFirst({ where: { id: userId, tenantId } });
    if (!row) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const user = toUser(row);
    const apiKeys = await listPersonalApiKeysForUser(tenantId, userId);

    return NextResponse.json({
      exportedAt: new Date().toISOString(),
      lawfulBasis:
        "Contract performance and legitimate interest in secure multi-tenant threat intelligence operations.",
      personalData: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        positionTitle: user.positionTitle,
        team: user.team,
        role: user.role,
        tenantId: user.tenantId,
        qualityScore: user.qualityScore,
        canRead: user.canRead,
        canEdit: user.canEdit,
        canSubmitIndicators: user.canSubmitIndicators,
      },
      apiKeys: apiKeys.map((k) => ({
        id: k.id,
        name: k.name,
        prefix: k.prefix,
        status: k.status,
        createdAt: k.createdAt,
        expiresAt: k.expiresAt,
        lastUsedAt: k.lastUsedAt,
        lastUsedIp: k.lastUsedIp,
      })),
      note: "Request account erasure through your tenant administrator. Secrets and API key values are never included in exports.",
    });
  });
}
