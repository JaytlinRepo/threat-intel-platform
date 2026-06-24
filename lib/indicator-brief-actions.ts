"use server";

import { generateIndicatorBriefWithAzure } from "./indicator-brief-llm";
import type {
  IndicatorAgentBrief,
  IndicatorBriefSource,
  IndicatorBriefToolContext,
} from "./indicator-brief-types";
import { isAzureOpenAiConfigured } from "./server/azure-openai";
import { mergeBulletLists } from "./vendor-intel-snapshot";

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
  source: IndicatorBriefSource;
  configured: boolean;
};

export async function generateIndicatorBriefAction(
  toolContext: IndicatorBriefToolContext
): Promise<GenerateIndicatorBriefResponse> {
  const fallback = deterministicFromToolContext(toolContext);
  const configured = isAzureOpenAiConfigured();

  if (!configured) {
    return { brief: fallback, source: "deterministic", configured: false };
  }

  const azure = await generateIndicatorBriefWithAzure(toolContext);
  if (azure) {
    const bullets = mergeBulletLists(toolContext.externalToolFacts, azure.bullets).slice(0, 10);
    return {
      brief: { ...azure, bullets },
      source: "azure",
      configured: true,
    };
  }

  return { brief: fallback, source: "deterministic", configured: true };
}

export async function getIndicatorBriefAzureStatusAction(): Promise<{ configured: boolean }> {
  return { configured: isAzureOpenAiConfigured() };
}
