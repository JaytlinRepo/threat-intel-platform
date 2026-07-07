import { NextResponse } from "next/server";
import { getSessionAuth } from "@/lib/auth/resolve-tenant";
import { runIndicatorBriefGenerationAction } from "@/lib/indicator-brief-actions";
import { isBriefGenerationAborted } from "@/lib/indicator-brief-abort";
import { requireSessionForSensitiveRoutes } from "@/lib/security/production-hardening";
import type { IndicatorBriefToolContext } from "@/lib/indicator-brief-types";
import type { IndicatorSuggestedStep } from "@/lib/indicator-suggested-actions";

export const maxDuration = 120;

export async function POST(request: Request) {
  const auth = await getSessionAuth();
  if (requireSessionForSensitiveRoutes() && !auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: {
    toolContext?: IndicatorBriefToolContext;
    deterministicSteps?: IndicatorSuggestedStep[];
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!body.toolContext || !Array.isArray(body.deterministicSteps)) {
    return NextResponse.json({ error: "toolContext and deterministicSteps required" }, { status: 400 });
  }

  try {
    const result = await runIndicatorBriefGenerationAction(
      body.toolContext,
      body.deterministicSteps
    );
    return NextResponse.json(result);
  } catch (error) {
    if (isBriefGenerationAborted(error) || request.signal.aborted) {
      return new NextResponse(null, { status: 499 });
    }
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json({ error: "Brief generation failed" }, { status: 500 });
  }
}
