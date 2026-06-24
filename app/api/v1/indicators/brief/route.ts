import { NextResponse } from "next/server";
import { getSessionAuth } from "@/lib/auth/resolve-tenant";
import {
  generateIndicatorBriefResponse,
  type GenerateIndicatorBriefResponse,
} from "@/lib/indicator-brief-generate";
import { isBriefGenerationAborted } from "@/lib/indicator-brief-abort";
import type { IndicatorBriefToolContext } from "@/lib/indicator-brief-types";
import type { IndicatorSuggestedStep } from "@/lib/indicator-suggested-actions";

export async function POST(request: Request) {
  const hasAuthSecret = Boolean(process.env.AUTH_SECRET?.trim());
  const auth = await getSessionAuth();
  if (hasAuthSecret && !auth) {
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
    const result: GenerateIndicatorBriefResponse = await generateIndicatorBriefResponse(
      body.toolContext,
      body.deterministicSteps,
      request.signal
    );
    return NextResponse.json(result);
  } catch (error) {
    if (isBriefGenerationAborted(error) || request.signal.aborted) {
      return new NextResponse(null, { status: 499 });
    }
    return NextResponse.json({ error: "Brief generation failed" }, { status: 500 });
  }
}
