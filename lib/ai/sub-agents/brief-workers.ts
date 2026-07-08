import { generateIndicatorBriefWithAzure } from "@/lib/indicator-brief-llm";
import { generateThinkingTraceWithAzure } from "@/lib/indicator-brief-thinking-llm";
import { refineSuggestedStepsWithAzure } from "@/lib/indicator-brief-suggested-steps-llm";
import type { IndicatorAgentBrief, IndicatorBriefToolContext } from "@/lib/indicator-brief-types";
import type { IndicatorSuggestedStep } from "@/lib/indicator-suggested-actions";
import type { SubAgentWorker } from "./types";

/** Shared orchestrator input — each worker reads only its slice. */
export type BriefSubAgentInput = {
  toolContext: IndicatorBriefToolContext;
  deterministicSteps: IndicatorSuggestedStep[];
};

export type BriefSubAgentOutputs = {
  "brief.synthesis": IndicatorAgentBrief;
  "brief.steps": IndicatorSuggestedStep[];
  "brief.thinking": string;
};

export const BRIEF_SYNTHESIS_WORKER: SubAgentWorker<BriefSubAgentInput, IndicatorAgentBrief> = {
  id: "brief.synthesis",
  task: "brief.synthesize",
  description: "Synthesize headline, summary, and evidence bullets from tool context.",
  run: async (input, signal) => generateIndicatorBriefWithAzure(input.toolContext, signal),
};

export const BRIEF_STEPS_WORKER: SubAgentWorker<BriefSubAgentInput, IndicatorSuggestedStep[]> = {
  id: "brief.steps",
  task: "brief.steps",
  description: "Refine deterministic next-step recommendations for clarity and urgency.",
  run: async (input, signal) =>
    refineSuggestedStepsWithAzure(input.toolContext, input.deterministicSteps, signal),
};

export const BRIEF_THINKING_WORKER: SubAgentWorker<BriefSubAgentInput, string> = {
  id: "brief.thinking",
  task: "brief.thinking",
  description: "Write a short first-person reasoning trace while synthesis runs.",
  run: async (input, signal) => generateThinkingTraceWithAzure(input.toolContext, signal),
};

export const BRIEF_SUB_AGENTS = [
  BRIEF_SYNTHESIS_WORKER,
  BRIEF_STEPS_WORKER,
  BRIEF_THINKING_WORKER,
] as const;
