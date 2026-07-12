/**
 * Platform agent deliver path — research tools + synthesis + web citations.
 */

import { runResearchDeliverLoop, researchToolSteps } from "./loop/research-loop";
import { runLlmToolLoop } from "./loop/llm-tool-loop";
import type { PlannerChatMessage } from "./loop/llm-tool-loop";
import { buildWebSearchQuery, isWebSearchRequest } from "./tools/web-search";
import {
  isLookupAssociationQuestion,
  isLookupCveQuestion,
} from "./lookup-indicator-analysis";
import {
  isLookupStandaloneAnalystTopic,
  isLookupThreatActorQuestion,
  isLookupTechniqueTopicQuestion,
} from "./lookup-analyst-research";
import { shouldUseWorkbenchSearch, resolveAppNavigation } from "./app-routes";
import { isIndicatorScopedQuestion } from "./session-memory";
import type { AgentResearchRunContext } from "./research-tools/context";
import {
  runAgentResearchTools,
  shouldRunAgentResearchTools,
} from "./research-tools/run-research-tools";
import {
  formatAssociationDeliverReply,
} from "./research-tools/associated-ioc-lookup";
import type { AgentResearchBundle } from "./research-tools/types";
import { joinAgentSections } from "./reply-presentation";
import { appendResearchPivotOffer } from "./research-pivot-offer";
import {
  formatWebArticlesDeterministic,
  partitionArticleWebCitations,
} from "./web-article-synthesis";
import type { AgentToolStep, AgentWebCitation } from "./types";

export function isPlatformResearchDeliverQuestion(
  question: string,
  ctx: Pick<AgentResearchRunContext, "surface" | "lookupSession" | "tenant" | "pageContext">
): boolean {
  // Enterprise-only gate — never call this from Lookup deliver.
  if (resolveAppNavigation(question)) return false;
  return (
    shouldRunAgentResearchTools(question, ctx) ||
    isWebSearchRequest(question) ||
    isLookupCveQuestion(question) ||
    isLookupThreatActorQuestion(question) ||
    isLookupTechniqueTopicQuestion(question) ||
    isLookupAssociationQuestion(question)
  );
}

function platformOpener(question: string): string | undefined {
  if (isLookupAssociationQuestion(question)) {
    return "Here's what I found for **associated indicators** in your tenant and vendor enrichment.";
  }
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

async function buildWebArticleReplyBody(input: {
  question: string;
  citations: AgentWebCitation[];
  indicatorValue?: string;
  synthesizeWebArticles?: (input: {
    question: string;
    citations: AgentWebCitation[];
    indicatorValue?: string;
    topicLabel?: string;
  }) => Promise<{ prose: string; source: "azure" | "deterministic" }>;
}): Promise<string> {
  const { substantive } = partitionArticleWebCitations(input.citations);

  if (substantive.length > 0 && input.synthesizeWebArticles) {
    const synthesized = await input.synthesizeWebArticles({
      question: input.question,
      citations: substantive,
      indicatorValue: input.indicatorValue,
    });
    return synthesized.prose;
  }

  return formatWebArticlesDeterministic({
    question: input.question,
    citations: input.citations,
    indicatorValue: input.indicatorValue,
  });
}

function focusIndicatorValue(ctx: AgentResearchRunContext): string | undefined {
  const id =
    ctx.pageContext?.focus?.kind === "indicator"
      ? ctx.pageContext.focus.id
      : ctx.pageContext?.routeIndicatorId ?? ctx.threadFocus?.indicatorId;
  if (!id || !ctx.tenant) return undefined;
  return ctx.tenant.indicators.find((row) => row.id === id)?.value;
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
  synthesizeWebArticles?: (input: {
    question: string;
    citations: AgentWebCitation[];
    indicatorValue?: string;
    topicLabel?: string;
  }) => Promise<{ prose: string; source: "azure" | "deterministic" }>;
  /** Server-action tool planner (Sonnet); absent/null → deterministic planning. */
  planTools?: (messages: PlannerChatMessage[]) => Promise<string | null>;
  newToolStepId: () => string;
}): Promise<{
  content: string;
  citations?: AgentWebCitation[];
  toolSteps?: AgentToolStep[];
}> {
  if (!isPlatformResearchDeliverQuestion(input.question, input.researchContext)) {
    return { content: input.baseContent };
  }

  const wantsAssociation = isLookupAssociationQuestion(input.question);
  const wantsWeb =
    isWebSearchRequest(input.question) ||
    isLookupStandaloneAnalystTopic(input.question, input.researchContext.messages ?? []) ||
    isLookupCveQuestion(input.question) ||
    isLookupThreatActorQuestion(input.question) ||
    wantsAssociation;

  const initialQuery = isWebSearchRequest(input.question)
    ? buildWebSearchQuery(input.question)
    : input.question;

  let bundle: AgentResearchBundle;
  let webCitations: AgentWebCitation[] = [];
  let toolSteps: AgentToolStep[] = [];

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
  const indicatorValue = focusIndicatorValue(input.researchContext);

  if (wantsAssociation) {
    const assocTool = bundle.tools.find((tool) => tool.toolId === "associated_ioc_lookup");
    const content = appendResearchPivotOffer(
      joinAgentSections(
        opener,
        formatAssociationDeliverReply({
          value: indicatorValue ?? "this indicator",
          tool: assocTool,
          webCitationCount: webCitations.length,
          platform: true,
        })
      ),
      {
        question: input.question,
        claims: bundle.claims,
        citations: webCitations,
        excludeIoc: indicatorValue,
      }
    );
    return {
      content,
      citations: webCitations.length > 0 ? webCitations : assocTool?.citations,
      toolSteps: toolSteps.length ? toolSteps : undefined,
    };
  }

  let body = input.baseContent;
  if (bundle.claims.length > 0 && input.synthesizeResearch) {
    const synthesized = await input.synthesizeResearch({
      question: input.question,
      bundle,
    });
    body = synthesized.prose;
  } else if (bundle.claims.length > 0) {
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

  if (webCitations.length > 0 && bundle.claims.length === 0) {
    body = await buildWebArticleReplyBody({
      question: input.question,
      citations: webCitations,
      indicatorValue,
      synthesizeWebArticles: input.synthesizeWebArticles,
    });
  } else if (webCitations.length > 0) {
    const webBody = await buildWebArticleReplyBody({
      question: input.question,
      citations: webCitations,
      indicatorValue,
      synthesizeWebArticles: input.synthesizeWebArticles,
    });
    if (webBody.trim()) {
      body = joinAgentSections(body, webBody.trim());
    }
  }

  const content = appendResearchPivotOffer(joinAgentSections(opener, body), {
    question: input.question,
    claims: bundle.claims,
    citations: webCitations,
    excludeIoc: indicatorValue,
  });

  if (bundle.claims.length === 0 && webCitations.length === 0) {
    return { content: input.baseContent };
  }

  return {
    content,
    citations: webCitations.length > 0 ? webCitations : undefined,
    toolSteps: toolSteps.length ? toolSteps : undefined,
  };
}
