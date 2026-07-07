import { NextResponse } from "next/server";
import { ideEnsureBriefAction } from "@/lib/ide/actions";
import { getSessionAuth } from "@/lib/auth/resolve-tenant";
import { requireSessionForSensitiveRoutes } from "@/lib/security/production-hardening";

export const maxDuration = 120;

export async function POST(request: Request) {
  const auth = await getSessionAuth();
  if (requireSessionForSensitiveRoutes() && !auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { sessionId?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!body.sessionId?.trim()) {
    return NextResponse.json({ error: "sessionId required" }, { status: 400 });
  }

  try {
    const result = await ideEnsureBriefAction(body.sessionId.trim());
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("[lookup/brief] synthesis failed:", error);
    return NextResponse.json({ error: "Brief generation failed" }, { status: 500 });
  }
}
