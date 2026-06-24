"use server";

import { generateIndicatorBriefResponse } from "./indicator-brief-generate";
import type { IndicatorSuggestedStep } from "./indicator-suggested-actions";
import type { IndicatorBriefToolContext } from "./indicator-brief-types";
import { isAzureOpenAiConfigured } from "./server/azure-openai";

export type { GenerateIndicatorBriefResponse } from "./indicator-brief-generate";

export async function generateIndicatorBriefAction(
  toolContext: IndicatorBriefToolContext,
  deterministicSteps: IndicatorSuggestedStep[]
) {
  return generateIndicatorBriefResponse(toolContext, deterministicSteps);
}

export async function getIndicatorBriefAzureStatusAction(): Promise<{ configured: boolean }> {
  return { configured: isAzureOpenAiConfigured() };
}
