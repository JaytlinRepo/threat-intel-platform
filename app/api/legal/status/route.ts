import { NextResponse } from "next/server";
import { getSessionAuth } from "@/lib/auth/resolve-tenant";
import { getLegalAcceptanceStatus } from "@/lib/legal/acceptance-status";
import { legalAcceptanceRequired } from "@/lib/legal/acceptance-policy";

export async function GET() {
  const session = await getSessionAuth();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!legalAcceptanceRequired()) {
    return NextResponse.json({
      required: false,
      pending: [],
      accepted: [],
    });
  }

  const status = await getLegalAcceptanceStatus({
    tenantId: session.tenantId,
    userId: session.userId,
    role: session.role,
  });

  return NextResponse.json(status);
}
