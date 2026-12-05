import { orchestrateIndicatorBriefGeneration } from "@/lib/indicator-brief-orchestrator";
import { isBriefGenerationAborted } from "@/lib/indicator-brief-abort";
import { buildSynthesisThinkingTrace } from "@/lib/indicator-brief-thinking-trace";
import { formatAgentBriefProse } from "@/lib/indicator-brief-prose";
import type {
  IndicatorAgentBrief,
  IndicatorBriefSource,
  IndicatorBriefToolContext,
} from "@/lib/indicator-brief-types";
import type { IndicatorSuggestedStep } from "@/lib/indicator-suggested-actions";
import { isAzureOpenAiConfigured } from "@/lib/server/azure-openai";
import { isIdeBriefDeterministicOnly } from "@/lib/ide/local-dev-flags";

export function deterministicBriefFromToolContext(
  ctx: IndicatorBriefToolContext
): IndicatorAgentBrief {
  const bullets = [
    ...ctx.platform.scoreReasoning.slice(0, 3),
    ...ctx.externalToolFacts,
  ];
  if (ctx.platform.orgExposure) bullets.push(ctx.platform.orgExposure);
  if (ctx.platform.recommendation.reasons.length > 0) {
    bullets.push(ctx.platform.recommendation.reasons[0]!);
  }

  const uniqueBullets = [...new Set(bullets.map((b) => b.trim()).filter(Boolean))].slice(0, 6);

  return formatAgentBriefProse({
    headline: ctx.platform.recommendation.actionLabel,
    summary: ctx.platform.narrativeSummary,
    bullets: uniqueBullets.length > 0 ? uniqueBullets : [ctx.platform.verdictLine],
    sourceLinks: ctx.sourceLinks,
  });
}

export type GenerateIndicatorBriefResponse = {
  brief: IndicatorAgentBrief;
  suggestedSteps: IndicatorSuggestedStep[];
  thinkingTrace: string;
  source: IndicatorBriefSource;
  stepsSource: IndicatorBriefSource;
  configured: boolean;
  /**
   * Fingerprint of the enrichment snapshot this brief was synthesized from
   * (see lib/ide/brief-snapshot.ts). Stamped only on the Lookup path so a cached
   * brief is reused only when it matches the snapshot the verdict now scores.
   * Optional: enterprise briefs and pre-invariant cache rows leave it undefined.
   */
  enrichmentFingerprint?: string;
};

/** Single server entry for IDE + enterprise indicator brief generation. */
export async function runBriefGeneration(
  toolContext: IndicatorBriefToolContext,
  deterministicSteps: IndicatorSuggestedStep[],
  signal?: AbortSignal
): Promise<GenerateIndicatorBriefResponse> {
  const fallback = deterministicBriefFromToolContext(toolContext);
  const configured = isAzureOpenAiConfigured();

  if (!configured || isIdeBriefDeterministicOnly()) {
    return {
      brief: fallback,
      suggestedSteps: deterministicSteps,
      thinkingTrace: buildSynthesisThinkingTrace(toolContext, {
        azureConfigured: configured && !isIdeBriefDeterministicOnly(),
      }),
      source: "deterministic",
      stepsSource: "deterministic",
      configured,
    };
  }

  try {
    const result = await orchestrateIndicatorBriefGeneration({
      toolContext,
      deterministicBrief: fallback,
      deterministicSteps,
      signal,
    });

    return {
      brief: result.brief ?? fallback,
      suggestedSteps: result.suggestedSteps,
      thinkingTrace: result.thinkingTrace,
      source: result.briefFromAzure ? "azure" : "deterministic",
      stepsSource: result.stepsFromAzure ? "azure" : "deterministic",
      configured: true,
    };
  } catch (error) {
    if (isBriefGenerationAborted(error)) throw error;
    throw error;
  }
}
