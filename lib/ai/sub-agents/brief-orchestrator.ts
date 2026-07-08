import { throwIfAborted, isBriefGenerationAborted } from "@/lib/indicator-brief-abort";
import { buildSynthesisThinkingTrace } from "@/lib/indicator-brief-thinking-trace";
import type { IndicatorAgentBrief, IndicatorBriefToolContext } from "@/lib/indicator-brief-types";
import type { IndicatorSuggestedStep } from "@/lib/indicator-suggested-actions";
import { isAzureOpenAiConfigured } from "@/lib/server/azure-openai";
import { mergeBulletLists } from "@/lib/vendor-intel-snapshot";
import { BRIEF_SUB_AGENTS, type BriefSubAgentOutputs, type BriefSubAgentInput } from "./brief-workers";
import { runSubAgentsParallel } from "./run-sub-agents";

export type BriefOrchestrationResult = {
  brief: IndicatorAgentBrief | null;
  suggestedSteps: IndicatorSuggestedStep[];
  thinkingTrace: string;
  briefFromAzure: boolean;
  stepsFromAzure: boolean;
};

const ORCHESTRATOR_ID = "indicator.brief";

export async function orchestrateBriefSubAgents(input: {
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
    const { workers } = await runSubAgentsParallel<
      BriefSubAgentInput,
      BriefSubAgentOutputs
    >(ORCHESTRATOR_ID, [...BRIEF_SUB_AGENTS], { toolContext, deterministicSteps }, signal);

    throwIfAborted(signal);

    const azureBrief = workers["brief.synthesis"].output;
    const azureSteps = workers["brief.steps"].output;
    const azureThinking = workers["brief.thinking"].output;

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
