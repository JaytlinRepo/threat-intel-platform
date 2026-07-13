import { NextResponse } from "next/server";
import { requireIdeSession } from "@/lib/ide/require-session";
import {
  ingestLookupAnalyticsBatch,
  isLookupAnalyticsKind,
  type LookupAnalyticsClientEvent,
  type LookupAnalyticsKind,
} from "@/lib/ide/product-analytics";
import { isDatabaseConfigured } from "@/lib/db/config";

export const runtime = "nodejs";

function parseEvents(raw: unknown): LookupAnalyticsClientEvent[] {
  if (!Array.isArray(raw)) return [];
  const events: LookupAnalyticsClientEvent[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    if (typeof row.kind !== "string" || !isLookupAnalyticsKind(row.kind)) continue;
    const event: LookupAnalyticsClientEvent = {
      kind: row.kind as LookupAnalyticsKind,
    };
    if (typeof row.path === "string") event.path = row.path;
    if (typeof row.target === "string") event.target = row.target;
    if (typeof row.at === "string") event.at = row.at;
    if (row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)) {
      event.metadata = row.metadata as Record<string, unknown>;
    }
    events.push(event);
  }
  return events;
}

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ accepted: 0, skipped: true }, { status: 200 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const payload = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const clientSessionId =
    typeof payload.clientSessionId === "string" ? payload.clientSessionId.trim() : "";
  if (!clientSessionId) {
    return NextResponse.json({ error: "clientSessionId required" }, { status: 400 });
  }

  const events = parseEvents(payload.events);
  if (events.length === 0) {
    return NextResponse.json({ accepted: 0 }, { status: 200 });
  }

  try {
    const { session } = await requireIdeSession();
    const result = await ingestLookupAnalyticsBatch({
      tenantId: session.tenantId,
      userId: session.userId,
      clientSessionId,
      userAgent: request.headers.get("user-agent"),
      events,
    });
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unauthorized";
    const status = /sign in|lookup account/i.test(message) ? 401 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
