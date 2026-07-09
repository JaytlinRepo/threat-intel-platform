/**
 * Platform agent deliver path — research tools + synthesis + web citations.
 */

import { runResearchDeliverLoop, researchToolSteps } from "./loop/research-loop";
import { runLlmToolLoop } from "./loop/llm-tool-loop";
import type { ChatMessage } from "@/lib/server/azure-openai";
import { buildWebSearchQuery, isWebSearchRequest } from "./tools/web-search";
import { isLookupCveQuestion } from "./lookup-indicator-analysis";
import {
  isLookupStandaloneAnalystTopic,
  isLookupThreatActorQuestion,
  isLookupTechniqueTopicQuestion,
} from "./lookup-analyst-research";
import { shouldUseWorkbenchSearch } from "./app-routes";
import { isIndicatorScopedQuestion } from "./session-memory";
import type { AgentResearchRunContext } from "./research-tools/context";
import {
  runAgentResearchTools,
  shouldRunAgentResearchTools,
} from "./research-tools/run-research-tools";
import type { AgentResearchBundle } from "./research-tools/types";
import { joinAgentSections } from "./reply-presentation";
import type { AgentToolStep, AgentWebCitation } from "./types";

export function isPlatformResearchDeliverQuestion(
  question: string,
  ctx: Pick<AgentResearchRunContext, "surface" | "lookupSession" | "tenant" | "pageContext">
): boolean {
  return (
    shouldRunAgentResearchTools(question, ctx) ||
    isWebSearchRequest(question) ||
    isLookupCveQuestion(question) ||
    isLookupThreatActorQuestion(question) ||
    isLookupTechniqueTopicQuestion(question)
  );
}

function platformOpener(question: string): string | undefined {
  if (shouldUseWorkbenchSearch(question)) {
    return "Here's what I found in **your workbench inventory**.";
  }
  if (isIndicatorScopedQuestion(question)) {
    return "Here's what I have on **this indicator** in your tenant.";
  }
  if (isLookupThreatActorQuestion(question)) {
    return "Here's threat-group context from **your tenant and public references**.";
  }
  if (isLookupCveQuestion(question)) {
    return "Here's **CVE reference context** from platform feeds.";
  }
  return undefined;
}

export async function enrichPlatformAgentDeliverReply(input: {
  question: string;
  baseContent: string;
  researchContext: AgentResearchRunContext;
  webSearch: (query: string) => Promise<{
    ok: boolean;
    message?: string;
    citations?: AgentWebCitation[];
  }>;
  synthesizeResearch?: (input: {
    question: string;
    bundle: AgentResearchBundle;
  }) => Promise<{ prose: string; source: "azure" | "deterministic" }>;
  /** Server-action tool planner (Sonnet); absent/null → deterministic planning. */
  planTools?: (messages: ChatMessage[]) => Promise<string | null>;
  newToolStepId: () => string;
}): Promise<{
  content: string;
  citations?: AgentWebCitation[];
  toolSteps?: AgentToolStep[];
}> {
  if (!isPlatformResearchDeliverQuestion(input.question, input.researchContext)) {
    return { content: input.baseContent };
  }

  const wantsWeb =
    isWebSearchRequest(input.question) ||
    isLookupStandaloneAnalystTopic(input.question, input.researchContext.messages ?? []) ||
    isLookupCveQuestion(input.question) ||
    isLookupThreatActorQuestion(input.question);

  const initialQuery = isWebSearchRequest(input.question)
    ? buildWebSearchQuery(input.question)
    : input.question;

  let bundle: AgentResearchBundle;
  let webCitations: AgentWebCitation[] = [];
  let toolSteps: AgentToolStep[] = [];

  // Sonnet-planned tool loop when a server-side planner is wired — falls back
  // to the code-planned path on any planner failure (null result).
  let llmPlanned: Awaited<ReturnType<typeof runLlmToolLoop>> = null;
  if (input.planTools) {
    llmPlanned = await runLlmToolLoop({
      question: input.question,
      researchContext: input.researchContext,
      webSearch: input.webSearch,
      newToolStepId: input.newToolStepId,
      planFn: input.planTools,
    });
  }

  if (llmPlanned) {
    bundle = llmPlanned.bundle;
    webCitations = llmPlanned.webCitations;
    toolSteps = llmPlanned.toolSteps;
  } else if (wantsWeb) {
    const loopResult = await runResearchDeliverLoop({
      question: input.question,
      initialWebQuery: initialQuery,
      researchContext: input.researchContext,
      webSearch: input.webSearch,
      newToolStepId: input.newToolStepId,
    });
    bundle = loopResult.bundle;
    webCitations = loopResult.webCitations;
    toolSteps = loopResult.toolSteps;
  } else {
    bundle = runAgentResearchTools(input.question, input.researchContext);
    toolSteps = researchToolSteps(bundle, input.newToolStepId);
  }

  const opener = platformOpener(input.question);

  let body = input.baseContent;
  if (bundle.claims.length > 0 && input.synthesizeResearch) {
    const synthesized = await input.synthesizeResearch({
      question: input.question,
      bundle,
    });
    body = synthesized.prose;
  } else if (bundle.claims.length > 0) {
    // Deterministic fallback — never dump the raw claim list. Dedupe, cap,
    // and note what was held back so the reply stays scannable.
    const seen = new Set<string>();
    const unique = bundle.claims.filter((claim) => {
      if (seen.has(claim.fact)) return false;
      seen.add(claim.fact);
      return true;
    });
    const MAX_FALLBACK_CLAIMS = 8;
    const shown = unique.slice(0, MAX_FALLBACK_CLAIMS);
    const lines = shown.map((claim) => `• ${claim.fact}`);
    if (unique.length > shown.length) {
      lines.push(`_…${unique.length - shown.length} more findings — ask me to narrow down._`);
    }
    body = lines.join("\n");
  }

  const content =
    webCitations.length > 0
      ? joinAgentSections(opener, body, "**From the open web**")
      : joinAgentSections(opener, body);

  if (bundle.claims.length === 0 && webCitations.length === 0) {
    return { content: input.baseContent };
  }

  return {
    content,
    citations: webCitations.length > 0 ? webCitations : undefined,
    toolSteps: toolSteps.length ? toolSteps : undefined,
  };
}
