/**
 * Platform agent deliver path — research tools + synthesis + web citations.
 */

import { runResearchDeliverLoop, researchToolSteps } from "./loop/research-loop";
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

  if (wantsWeb) {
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
    body = bundle.claims.map((claim) => `• ${claim.fact}`).join("\n");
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
