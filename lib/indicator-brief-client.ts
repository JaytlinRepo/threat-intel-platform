import type { GenerateIndicatorBriefResponse } from "@/lib/indicator-brief-generate";
import type { IndicatorBriefToolContext } from "@/lib/indicator-brief-types";
import type { IndicatorSuggestedStep } from "@/lib/indicator-suggested-actions";

async function postBriefApi<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Brief API failed (${res.status}): ${text.slice(0, 240)}`);
  }
  return res.json() as Promise<T>;
}

/** Enterprise indicator detail — long-running synthesis via HTTP (not Server Actions). */
export function requestIndicatorBriefGeneration(
  toolContext: IndicatorBriefToolContext,
  deterministicSteps: IndicatorSuggestedStep[]
): Promise<GenerateIndicatorBriefResponse> {
  return postBriefApi<GenerateIndicatorBriefResponse>("/api/v1/indicators/brief", {
    toolContext,
    deterministicSteps,
  });
}

/** Analyst IDE lookup brief — same transport as enterprise for origin + timeout reliability. */
export function requestLookupBriefGeneration(
  sessionId: string
): Promise<GenerateIndicatorBriefResponse> {
  return postBriefApi<GenerateIndicatorBriefResponse>("/api/lookup/brief", { sessionId });
}
