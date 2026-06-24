// Parallel agent tasks — narrative brief + suggested steps run concurrently.

import { throwIfAborted, isBriefGenerationAborted } from "./indicator-brief-abort";
import { generateIndicatorBriefWithAzure } from "./indicator-brief-llm";
import { generateThinkingTraceWithAzure } from "./indicator-brief-thinking-llm";
import { buildSynthesisThinkingTrace } from "./indicator-brief-thinking-trace";
import { refineSuggestedStepsWithAzure } from "./indicator-brief-suggested-steps-llm";
import type { IndicatorAgentBrief, IndicatorBriefToolContext } from "./indicator-brief-types";
import type { IndicatorSuggestedStep } from "./indicator-suggested-actions";
import { isAzureOpenAiConfigured } from "./server/azure-openai";
import { mergeBulletLists } from "./vendor-intel-snapshot";

export type BriefOrchestrationResult = {
  brief: IndicatorAgentBrief | null;
  suggestedSteps: IndicatorSuggestedStep[];
  thinkingTrace: string;
  briefFromAzure: boolean;
  stepsFromAzure: boolean;
};

export async function orchestrateIndicatorBriefGeneration(input: {
  toolContext: IndicatorBriefToolContext;
  deterministicBrief: IndicatorAgentBrief;
  deterministicSteps: IndicatorSuggestedStep[];
  signal?: AbortSignal;
}): Promise<BriefOrchestrationResult> {
  const { toolContext, deterministicBrief, deterministicSteps, signal } = input;

  throwIfAborted(signal);

  if (!isAzureOpenAiConfigured()) {
    return {
      brief: deterministicBrief,
      suggestedSteps: deterministicSteps,
      thinkingTrace: buildSynthesisThinkingTrace(toolContext, { azureConfigured: false }),
      briefFromAzure: false,
      stepsFromAzure: false,
    };
  }

  throwIfAborted(signal);

  try {
    const [azureBrief, azureSteps, azureThinking] = await Promise.all([
      generateIndicatorBriefWithAzure(toolContext, signal),
      refineSuggestedStepsWithAzure(toolContext, deterministicSteps, signal),
      generateThinkingTraceWithAzure(toolContext, signal),
    ]);

    throwIfAborted(signal);

    let brief = deterministicBrief;
    let briefFromAzure = false;
    if (azureBrief) {
      const bullets = mergeBulletLists(toolContext.externalToolFacts, azureBrief.bullets).slice(
        0,
        10
      );
      brief = { ...azureBrief, bullets };
      briefFromAzure = true;
    }

    const suggestedSteps = azureSteps ?? deterministicSteps;

    return {
      brief,
      suggestedSteps,
      thinkingTrace:
        azureThinking ?? buildSynthesisThinkingTrace(toolContext, { azureConfigured: true }),
      briefFromAzure,
      stepsFromAzure: Boolean(azureSteps),
    };
  } catch (error) {
    if (isBriefGenerationAborted(error)) throw error;
    throw error;
  }
}
