"use server";

import { assessNarrative } from "@/lib/coach";
import { assessNarrativeWithAzure } from "@/lib/coach-llm";
import type { CoachAssessment } from "@/lib/coach";
import { isAzureOpenAiConfigured } from "@/lib/server/azure-openai";
import type { SubmissionDraft, ThreatGroup } from "@/lib/types";

export type CoachAssessmentSource = "deterministic" | "azure";

export type AssessNarrativeResponse = {
  assessment: CoachAssessment;
  source: CoachAssessmentSource;
};

export async function assessNarrativeAction(
  draft: SubmissionDraft,
  threatGroups: ThreatGroup[]
): Promise<AssessNarrativeResponse> {
  const narrative = (draft.contextOfObservation || "").trim();
  const deterministic = assessNarrative(draft, threatGroups);

  if (deterministic.insufficient || !isAzureOpenAiConfigured()) {
    return { assessment: deterministic, source: "deterministic" };
  }

  const azure = await assessNarrativeWithAzure(narrative, threatGroups);
  if (azure) return { assessment: azure, source: "azure" };
  return { assessment: deterministic, source: "deterministic" };
}

export async function getAzureCoachStatusAction(): Promise<{ configured: boolean }> {
  return { configured: isAzureOpenAiConfigured() };
}
