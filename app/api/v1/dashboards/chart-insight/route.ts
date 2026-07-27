import { NextResponse } from "next/server";
import { getSessionAuth } from "@/lib/auth/resolve-tenant";
import { requireSessionForSensitiveRoutes } from "@/lib/security/production-hardening";
import { generateChartInsight } from "@/lib/dashboard-chart-insight-llm";
import type { ChartInsightPayload } from "@/lib/dashboard-chart-insight-types";

const ALLOWED_KINDS = new Set<ChartInsightPayload["kind"]>([
  "daily_volume",
  "stacked_activity",
  "multi_metric",
  "period_delta",
  "ranked_bar",
  "type_mix",
  "forecast",
  "disposition",
]);

export async function POST(request: Request) {
  const auth = await getSessionAuth();
  if (requireSessionForSensitiveRoutes() && !auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { payload?: ChartInsightPayload };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const payload = body.payload;
  if (
    !payload ||
    typeof payload.label !== "string" ||
    typeof payload.windowDays !== "number" ||
    !ALLOWED_KINDS.has(payload.kind) ||
    !payload.facts ||
    typeof payload.facts !== "object"
  ) {
    return NextResponse.json({ error: "Invalid chart insight payload" }, { status: 400 });
  }

  try {
    const result = await generateChartInsight(payload, request.signal);
    return NextResponse.json(result);
  } catch {
    if (request.signal.aborted) {
      return new NextResponse(null, { status: 499 });
    }
    return NextResponse.json({ error: "Chart insight failed" }, { status: 500 });
  }
}
