"use server";

import { orchestrateIndicatorBriefGeneration } from "./indicator-brief-orchestrator";
import { buildSynthesisThinkingTrace } from "./indicator-brief-thinking-trace";
import type {
  IndicatorAgentBrief,
  IndicatorBriefSource,
  IndicatorBriefToolContext,
} from "./indicator-brief-types";
import type { IndicatorSuggestedStep } from "./indicator-suggested-actions";
import { isAzureOpenAiConfigured } from "./server/azure-openai";

function deterministicFromToolContext(ctx: IndicatorBriefToolContext): IndicatorAgentBrief {
  const bullets = [
    ...ctx.platform.scoreReasoning.slice(0, 3),
    ...ctx.externalToolFacts,
  ];
  if (ctx.platform.orgExposure) bullets.push(ctx.platform.orgExposure);
  if (ctx.platform.recommendation.reasons.length > 0) {
    bullets.push(ctx.platform.recommendation.reasons[0]!);
  }

  const uniqueBullets = [...new Set(bullets.map((b) => b.trim()).filter(Boolean))].slice(0, 6);

  return {
    headline: ctx.platform.recommendation.actionLabel,
    summary: ctx.platform.narrativeSummary,
    bullets: uniqueBullets.length > 0 ? uniqueBullets : [ctx.platform.verdictLine],
    sourceLinks: ctx.sourceLinks,
  };
}

export type GenerateIndicatorBriefResponse = {
  brief: IndicatorAgentBrief;
  suggestedSteps: IndicatorSuggestedStep[];
  thinkingTrace: string;
  source: IndicatorBriefSource;
  stepsSource: IndicatorBriefSource;
  configured: boolean;
};

export async function generateIndicatorBriefAction(
  toolContext: IndicatorBriefToolContext,
  deterministicSteps: IndicatorSuggestedStep[]
): Promise<GenerateIndicatorBriefResponse> {
  const fallback = deterministicFromToolContext(toolContext);
  const configured = isAzureOpenAiConfigured();

  if (!configured) {
    return {
      brief: fallback,
      suggestedSteps: deterministicSteps,
      thinkingTrace: buildSynthesisThinkingTrace(toolContext, { azureConfigured: false }),
      source: "deterministic",
      stepsSource: "deterministic",
      configured: false,
    };
  }

  const result = await orchestrateIndicatorBriefGeneration({
    toolContext,
    deterministicBrief: fallback,
    deterministicSteps,
  });

  return {
    brief: result.brief ?? fallback,
    suggestedSteps: result.suggestedSteps,
    thinkingTrace: result.thinkingTrace,
    source: result.briefFromAzure ? "azure" : "deterministic",
    stepsSource: result.stepsFromAzure ? "azure" : "deterministic",
    configured: true,
  };
}

export async function getIndicatorBriefAzureStatusAction(): Promise<{ configured: boolean }> {
  return { configured: isAzureOpenAiConfigured() };
}
