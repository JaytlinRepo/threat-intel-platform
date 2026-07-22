/**
 * Lookup agent deliver path — assembles research replies + tool outputs + web citations.
 */

import {
  assembleLookupStandaloneAnalystWebReply,
  buildLookupAnalystWebSearchQuery,
  formatLookupStandaloneAnalystOpener,
  formatLookupStandaloneAnalystReply,
  isLookupStandaloneAnalystTopic,
} from "./lookup-analyst-research";
import { isBareAffirmative, isLookupArticleFollowUpQuestion, isLookupConversationFollowUpQuestion, isLookupSessionScopedQuestion, resolveAffirmativeFollowUp, resolveResearchTopicFromConversation } from "./lookup-session-scope";
import {
  isLookupTermDefinitionQuestion,
  resolveLookupTermDefinitionLabel,
} from "./term-definition-question";
import {
  assembleLookupArticleWebReply,
  assembleLookupAssociationWebReply,
  assembleLookupCveWebReply,
  assembleLookupPublicWebReply,
  buildLookupAutoWebSearchQuery,
  formatLookupArticleDeliverIntro,
  formatLookupOpenResearchReply,
  isLookupArticleResearchQuestion,
  isLookupAssociationQuestion,
  isLookupAutoWebSearchQuestion,
  isLookupCveQuestion,
  isLookupPublicWebQuestion,
} from "./lookup-indicator-analysis";
import type { AgentLookupActiveSession } from "./lookup-research-context";
import {
  formatWebArticlesDeterministic,
  partitionArticleWebCitations,
} from "./web-article-synthesis";
import { runLlmToolLoop } from "./loop/llm-tool-loop";
import type { LoopMcpTool, PlannerChatMessage, RunMcpToolFn } from "./loop/llm-tool-loop";
import {
  runResearchDeliverLoop,
  researchToolSteps,
} from "./loop/research-loop";
import { augmentResearchBundle, hasPlatformResearchAnswer } from "./research-tools/augment-research-bundle";
import { runAgentResearchTools } from "./research-tools/run-research-tools";
import {
  buildMalwareRecencyAnswer,
  isMalwareRecencyQuestion,
} from "./research-tools/malware-recency";
import { enrichmentVendorCitations, threatFoxFamilyCitation } from "./vendor-citations";
import { describeInvalidIndicatorAttempt } from "./invalid-indicator";
import { formatAssociationDeliverReply } from "./research-tools/associated-ioc-lookup";
import { shouldRunAgentResearchTools } from "./research-tools/run-research-tools";
import type { AgentResearchBundle } from "./research-tools/types";
import type { AgentLookupResearchContext } from "./lookup-research-context";
import { joinAgentSections } from "./reply-presentation";
import { appendResearchPivotOffer } from "./research-pivot-offer";
import { sanitizeAgentReplyProse } from "./agent-reply-sanitize";
import { detectSmallTalk } from "./conversational";
import { isBulkCollectionHelpQuestion, lookupEnvironmentRedirect } from "./lookup-agent-rubric";
import { matchLookupAccountNav } from "./lookup-account-nav";
import { evaluateAgentChatGuardrails } from "./chat-guardrails";
import { parseLookupWorkflowIntent } from "./lookup-workflow-intent";
import type { AgentToolStep, AgentWebCitation, AgentMessage } from "./types";

export function isLookupWebResearchQuestion(
  question: string,
  messages: AgentMessage[] = []
): boolean {
  return (
    isLookupPublicWebQuestion(question) ||
    isLookupAssociationQuestion(question) ||
    isLookupCveQuestion(question) ||
    isLookupArticleResearchQuestion(question) ||
    isLookupStandaloneAnalystTopic(question, messages)
  );
}

export function shouldOverrideLookupEnvironmentRefusal(
  question: string,
  research: AgentLookupResearchContext | null | undefined,
  content: string,
  messages: AgentMessage[] = []
): boolean {
  return (
    isLookupWebResearchQuestion(question, messages) &&
    content.includes("Lookup only includes") &&
    (Boolean(research?.activeSession) || isLookupStandaloneAnalystTopic(question, messages))
  );
}

export function resolveLookupDeliverBaseContent(input: {
  question: string;
  baseContent: string;
  research: AgentLookupResearchContext | null | undefined;
  messages?: AgentMessage[];
}): string {
  const messages = input.messages ?? [];
  if (
    shouldOverrideLookupEnvironmentRefusal(
      input.question,
      input.research,
      input.baseContent,
      messages
    )
  ) {
    if (input.research?.activeSession) {
      return formatLookupOpenResearchReply(
        input.research.activeSession,
        input.research,
        input.question
      );
    }
    return formatLookupStandaloneAnalystReply(input.question, undefined, messages);
  }
  return input.baseContent;
}

function mergeCitations(
  research: AgentWebCitation[] | undefined,
  web: AgentWebCitation[] | undefined
): AgentWebCitation[] | undefined {
  const merged = [...(research ?? []), ...(web ?? [])].filter(
    (row) => row.url && row.url !== "#"
  );
  return merged.length > 0 ? merged : undefined;
}

function isLookupArticleWebSynthesisQuestion(question: string): boolean {
  return isLookupArticleResearchQuestion(question) || isLookupArticleFollowUpQuestion(question);
}

function conversationTopicLabel(question: string, messages: AgentMessage[]): string | undefined {
  if (isLookupTermDefinitionQuestion(question, messages)) {
    return resolveLookupTermDefinitionLabel(question, messages) ?? undefined;
  }
  if (!isLookupConversationFollowUpQuestion(question)) return undefined;
  return resolveResearchTopicFromConversation(messages)?.label;
}

async function buildWebArticleReplyBody(input: {
  question: string;
  citations: AgentWebCitation[];
  indicatorValue?: string;
  topicLabel?: string;
  synthesizeWebArticles?: (input: {
    question: string;
    citations: AgentWebCitation[];
    indicatorValue?: string;
    topicLabel?: string;
  }) => Promise<{ prose: string; source: "azure" | "deterministic" }>;
}): Promise<string> {
  const { substantive } = partitionArticleWebCitations(input.citations);

  if (substantive.length > 0) {
    if (input.synthesizeWebArticles) {
      const synthesized = await input.synthesizeWebArticles({
        question: input.question,
        citations: substantive,
        indicatorValue: input.indicatorValue,
        topicLabel: input.topicLabel,
      });
      return synthesized.prose;
    }

    return formatWebArticlesDeterministic({
      question: input.question,
      citations: substantive,
      indicatorValue: input.indicatorValue,
      topicLabel: input.topicLabel,
    });
  }

  return formatWebArticlesDeterministic({
    question: input.question,
    citations: input.citations,
    indicatorValue: input.indicatorValue,
    topicLabel: input.topicLabel,
  });
}

async function runArticleWebSynthesisBranch(input: {
  question: string;
  opener: () => string;
  query: string;
  indicatorValue?: string;
  topicLabel?: string;
  session?: AgentLookupActiveSession;
  webSearch: (query: string) => Promise<{
    ok: boolean;
    message?: string;
    citations?: AgentWebCitation[];
  }>;
  synthesizeWebArticles?: (input: {
    question: string;
    citations: AgentWebCitation[];
    indicatorValue?: string;
    topicLabel?: string;
  }) => Promise<{ prose: string; source: "azure" | "deterministic" }>;
  newToolStepId: () => string;
  researchBundle?: AgentResearchBundle;
}): Promise<{
  content: string;
  citations?: AgentWebCitation[];
  toolSteps?: AgentToolStep[];
}> {
  const toolSteps: AgentToolStep[] = input.researchBundle
    ? researchToolSteps(input.researchBundle, input.newToolStepId)
    : [];

  try {
    const wsResult = await input.webSearch(input.query);
    if (!wsResult.ok) {
      return {
        content: input.opener(),
        toolSteps: toolSteps.length ? toolSteps : undefined,
      };
    }

    const citations = wsResult.citations ?? [];
    if (citations.length > 0) {
      toolSteps.push({
        id: input.newToolStepId(),
        label: "Web search",
        detail: input.query,
      });
    }

    const body = await buildWebArticleReplyBody({
      question: input.question,
      citations,
      indicatorValue: input.indicatorValue,
      topicLabel: input.topicLabel,
      synthesizeWebArticles: input.synthesizeWebArticles,
    });

    const { substantive } = partitionArticleWebCitations(citations);
    const hasBody = body.trim().length > 0;
    const fallbackIntro =
      !hasBody && input.session != null
        ? formatLookupArticleDeliverIntro(input.session, {
            hasSubstantiveArticles: substantive.length > 0,
          })
        : !hasBody
          ? input.opener()
          : undefined;

    return {
      content: joinAgentSections(fallbackIntro, hasBody ? body : undefined),
      citations: citations.length > 0 ? citations : undefined,
      toolSteps: toolSteps.length ? toolSteps : undefined,
    };
  } catch {
    return {
      content: joinAgentSections(
        input.opener(),
        "Web search failed — check your connection or configure `TAVILY_API_KEY` for live article search."
      ),
      toolSteps: toolSteps.length ? toolSteps : undefined,
    };
  }
}

type LookupDeliverResult = {
  content: string;
  citations?: AgentWebCitation[];
  toolSteps?: AgentToolStep[];
};

function finalizeLookupDeliverResult(result: LookupDeliverResult): LookupDeliverResult {
  return { ...result, content: sanitizeAgentReplyProse(result.content) };
}

export async function enrichLookupAgentDeliverReply(
  input: Parameters<typeof deliverLookupAgentReply>[0]
): Promise<LookupDeliverResult> {
  return finalizeLookupDeliverResult(await deliverLookupAgentReply(input));
}

async function deliverLookupAgentReply(input: {
  question: string;
  baseContent: string;
  research: AgentLookupResearchContext | null | undefined;
  messages?: AgentMessage[];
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
  }) => Promise<{ prose: string; source: "azure" | "deterministic" }>;
  /** Server-action tool planner (Sonnet). When provided, the agent plans tools
   *  via the LLM; the deliver orchestration itself runs client-side so this
   *  must hop to the server. Absent/null → deterministic planning. */
  planTools?: (messages: PlannerChatMessage[]) => Promise<string | null>;
  /** User-registered MCP tools + their server-side executor. */
  mcpTools?: LoopMcpTool[];
  runMcpTool?: RunMcpToolFn;
  newToolStepId: () => string;
  /** Matched Skills playbook — injected into planner + research synthesis. */
  skillGuidance?: string;
  skillName?: string;
}): Promise<{
  content: string;
  citations?: AgentWebCitation[];
  toolSteps?: AgentToolStep[];
}> {
  const session = input.research?.activeSession;
  const messages = input.messages ?? [];

  // A bare affirmative ("yes", "go ahead") accepts the assistant's just-offered
  // research pivot. A single-entity offer resolves to a concrete topic ("look up
  // arosscloud.com") so downstream routing doesn't treat "yes" as a contentless
  // question (which the synthesizer answers with a "nothing concrete came through"
  // hedge). A multi-entity offer is ambiguous — ask which one before acting.
  if (isBareAffirmative(input.question)) {
    const followUp = resolveAffirmativeFollowUp(messages);
    if (followUp?.kind === "clarify") {
      return { content: followUp.prompt };
    }
    if (followUp?.kind === "act") input.question = followUp.question;
  }

  const content = resolveLookupDeliverBaseContent({
    question: input.question,
    baseContent: input.baseContent,
    research: input.research,
    messages,
  });

  // Greetings / thanks / declines / refusals — the sync builder already
  // answered in kind. Never let the research waterfall overwrite it with a
  // session dump or run web search for out-of-scope requests.
  const guardrails = evaluateAgentChatGuardrails(input.question, { surface: "analyst_ide" });
  // A time-window question about an OPEN malware dossier is answerable from its
  // timestamped IOCs — don't let the generic "time-windowed inventory" refusal
  // swallow it. Safety refusals (harmful/implementation/admin) are checked first
  // inside the guardrail, so only the environment-scope refusal is bypassed here.
  const malwareRecency = isMalwareRecencyQuestion(
    input.question,
    input.research?.activeMalware
  );
  const isEnvironmentRefusalOnly =
    guardrails.kind === "refusal" && guardrails.content === lookupEnvironmentRedirect();
  if (
    !(malwareRecency && isEnvironmentRefusalOnly) &&
    (guardrails.kind !== "allow" ||
      detectSmallTalk(input.question) ||
      isBulkCollectionHelpQuestion(input.question) ||
      // Account operations are answered + navigated by the sync builder; don't
      // let the research waterfall run a web search or overwrite the reply.
      matchLookupAccountNav(input.question))
  ) {
    return { content: guardrails.kind !== "allow" ? guardrails.content : content };
  }

  // A lookup attempt on a syntactically-invalid indicator (e.g. "999.999.999.999")
  // can never enrich — answer directly instead of web-searching a dead value.
  const invalidIndicator = describeInvalidIndicatorAttempt(input.question);
  if (invalidIndicator) {
    return { content: invalidIndicator };
  }

  const runLookupWebBranch = async (
    assemble: () => string,
    query: string,
    researchBundle?: AgentResearchBundle
  ): Promise<{
    content: string;
    citations?: AgentWebCitation[];
    toolSteps?: AgentToolStep[];
  }> => {
    const toolSteps: AgentToolStep[] = researchBundle
      ? researchToolSteps(researchBundle, input.newToolStepId)
      : [];

    try {
      const wsResult = await input.webSearch(query);
      if (!wsResult.ok) {
        return { content, toolSteps: toolSteps.length ? toolSteps : undefined };
      }
      if (wsResult.citations?.length) {
        toolSteps.push({
          id: input.newToolStepId(),
          label: "Web search",
          detail: query,
        });
      }
      const researchCitations = researchBundle?.tools.flatMap((tool) => tool.citations ?? []);
      return {
        content: assemble(),
        citations: mergeCitations(researchCitations, wsResult.citations),
        toolSteps: toolSteps.length ? toolSteps : undefined,
      };
    } catch {
      return {
        content: `${assemble()}\n\nWeb search failed — check your connection or configure \`TAVILY_API_KEY\` for live search.`,
        toolSteps: toolSteps.length ? toolSteps : undefined,
      };
    }
  };

  const runResearchSynthesisBranch = async (
    query: string
  ): Promise<{
    content: string;
    citations?: AgentWebCitation[];
    toolSteps?: AgentToolStep[];
  }> => {
    const researchContext = {
      question: input.question,
      surface: "analyst_ide" as const,
      lookupSession: session,
      messages,
    };
    const isStandalone = isLookupStandaloneAnalystTopic(input.question, messages);
    const isSessionScoped = Boolean(
      session && isLookupSessionScopedQuestion(input.question, session)
    );
    // Named feed / article asks ("what does Recorded Future feed have on this")
    // must not be answered by dumping unrelated session vendor enrichment.
    const prefersFeedOrArticleAnswer =
      isLookupArticleResearchQuestion(input.question) ||
      isLookupArticleFollowUpQuestion(input.question);
    const opener = prefersFeedOrArticleAnswer
      ? formatLookupStandaloneAnalystOpener(input.question, session, messages)
      : isSessionScoped && !isStandalone
        ? joinAgentSections(
            `Here's what I can pull together on **${session!.normalizedValue}** from this lookup session.`,
            session!.vendorSourceCount === 0
              ? "Want me to **refresh enrichment** if vendor data looks stale?"
              : undefined
          )
        : formatLookupStandaloneAnalystOpener(input.question, session, messages);

    // Sonnet-planned tool selection when a server-side planner is wired; the
    // code-planned research loop remains the fallback on any planner failure.
    const llmPlanned = input.planTools
      ? await runLlmToolLoop({
          question: input.question,
          researchContext,
          webSearch: input.webSearch,
          newToolStepId: input.newToolStepId,
          planFn: input.planTools,
          mcpTools: input.mcpTools,
          runMcpTool: input.runMcpTool,
          skillGuidance: input.skillGuidance,
        })
      : null;
    const loopResult =
      llmPlanned ??
      (await runResearchDeliverLoop({
        question: input.question,
        initialWebQuery: query,
        researchContext,
        webSearch: input.webSearch,
        newToolStepId: input.newToolStepId,
      }));
    const bundle = loopResult.bundle;

    // Build the answer as synthesized prose — tenant/research claims first,
    // then a summary of what the web sources actually say. Web results are
    // NEVER dumped as bare citation chips; they're summarized via Sonnet and
    // the citations ride below as supporting sources.
    const sections: string[] = [];
    const synthesizeQuestion = input.skillGuidance?.trim()
      ? `${input.question}\n\n${input.skillGuidance.trim()}`
      : input.question;

    if (input.skillName?.trim()) {
      loopResult.toolSteps = [
        {
          id: input.newToolStepId(),
          label: "Skill",
          detail: input.skillName.trim(),
        },
        ...loopResult.toolSteps,
      ];
    }

    if (bundle.claims.length > 0 && !prefersFeedOrArticleAnswer) {
      if (input.synthesizeResearch) {
        const synthesized = await input.synthesizeResearch({
          question: synthesizeQuestion,
          bundle,
        });
        sections.push(synthesized.prose);
      } else {
        sections.push(bundle.claims.map((claim) => `• ${claim.fact}`).join("\n"));
      }
    }

    // The web summary is a SUPPLEMENT for when the platform has nothing to say —
    // NOT a second, competing answer. When the platform already produced a
    // substantive research answer for this indicator (Block 1 above, from
    // bundle.claims), that structured verdict IS the answer; the web citations
    // still ride along as source chips (see the return below), but we must not
    // synthesize a second prose block from open-web excerpts. Those excerpts are
    // frequently just generic vendor homepages, and summarizing them yields a
    // "no usable detail about X" hedge that lands directly beneath a confident
    // "X is a Lumma Stealer C2" verdict — a self-contradiction. hasPlatformResearchAnswer
    // only recognizes CVE/technique/actor questions, so for a plain indicator
    // lookup it is always false and the old guard let the web block through even
    // when the platform had fully answered.
    const platformAnsweredIndicator = bundle.claims.length > 0 && !prefersFeedOrArticleAnswer;

    if (
      loopResult.webCitations.length > 0 &&
      !platformAnsweredIndicator &&
      (prefersFeedOrArticleAnswer || !hasPlatformResearchAnswer(input.question, bundle))
    ) {
      const webBody = await buildWebArticleReplyBody({
        question: synthesizeQuestion,
        citations: loopResult.webCitations,
        // Only anchor the web summary to the open IOC for session-scoped
        // questions — a standalone actor/CVE query is not about this session's value.
        indicatorValue: isStandalone ? undefined : session?.normalizedValue,
        synthesizeWebArticles: input.synthesizeWebArticles,
      });
      if (webBody.trim()) sections.push(webBody.trim());
    }

    let body = joinAgentSections(...sections);

    if (!body.trim()) {
      if (prefersFeedOrArticleAnswer) {
        const anchor = session?.normalizedValue;
        body = anchor
          ? `I checked curated feeds for **${anchor}** but didn’t find matching articles for that feed ask. Include the feed under **Feed library** if it isn’t already, or try naming the feed plus a topic (or ask for latest posts from that feed).`
          : `I checked curated feeds for that ask but didn’t find matching articles. Include the feed under **Feed library** if it isn’t already, or try a broader news phrasing.`;
      } else if (session) {
        // Planner found nothing new — keep the grounded session reply rather
        // than a generic standalone template, but surface what was attempted.
        return {
          content,
          toolSteps: loopResult.toolSteps.length ? loopResult.toolSteps : undefined,
        };
      } else {
        body = formatLookupStandaloneAnalystReply(input.question, session, messages)
          .replace(opener, "")
          .trim();
      }
    }

    const assembleContent = () =>
      appendResearchPivotOffer(joinAgentSections(opener, body), {
        question: input.question,
        claims: bundle.claims,
        citations: loopResult.webCitations,
        excludeIoc: session?.normalizedValue,
      });

    return {
      content: assembleContent(),
      citations: loopResult.webCitations.length > 0 ? loopResult.webCitations : undefined,
      toolSteps: loopResult.toolSteps.length ? loopResult.toolSteps : undefined,
    };
  };

  const runAssociationDeliverBranch = async (
    query: string
  ): Promise<{
    content: string;
    citations?: AgentWebCitation[];
    toolSteps?: AgentToolStep[];
  }> => {
    if (!session) {
      return { content };
    }

    const researchContext = {
      question: input.question,
      surface: "analyst_ide" as const,
      lookupSession: session,
      messages,
    };
    const bundle = runAgentResearchTools(input.question, researchContext);
    const assocTool = bundle.tools.find((tool) => tool.toolId === "associated_ioc_lookup");
    const toolSteps = researchToolSteps(bundle, input.newToolStepId);

    let webCitations: AgentWebCitation[] = [];
    try {
      const wsResult = await input.webSearch(query);
      if (wsResult.ok && wsResult.citations?.length) {
        webCitations = wsResult.citations;
        toolSteps.push({
          id: input.newToolStepId(),
          label: "Web search",
          detail: query,
        });
      }
    } catch {
      // Web failure is non-fatal — vendor peers still answer the question.
    }

    const researchCitations = assocTool?.citations ?? [];
    // Vendors that actually returned data for this indicator (VT, ThreatFox, OTX…)
    // become source links too, alongside the web citations.
    const vendorCitations = enrichmentVendorCitations(
      session.enrichment,
      session.indicatorType,
      session.normalizedValue
    );
    return {
      content: formatAssociationDeliverReply({
        value: session.normalizedValue,
        tool: assocTool,
        webCitationCount: webCitations.length,
      }),
      citations: mergeCitations(researchCitations, [...webCitations, ...vendorCitations]),
      toolSteps: toolSteps.length ? toolSteps : undefined,
    };
  };

  // LLM-first routing: when Sonnet is configured, let the planner decide which
  // tools to run for any research-shaped question — including off-screen actors,
  // CVEs, or web reporting while a different session is open. This is the
  // primary path; the deterministic waterfall below is the fallback (and the
  // only path in tests / when Azure is unconfigured). Imperative workflow
  // commands (compare / reopen / refresh) stay on their own fast paths.
  const isWorkflowCommand =
    parseLookupWorkflowIntent(input.question, input.research).length > 0;

  // Time-window question over an open malware dossier — answer deterministically
  // from its timestamped IOCs (no LLM, no fetch). e.g. "Cobalt Strike last 24h".
  if (malwareRecency && input.research?.activeMalware) {
    const answer = buildMalwareRecencyAnswer(input.research.activeMalware, input.question);
    if (answer) {
      const { familyId, printable } = input.research.activeMalware;
      const citations = familyId ? [threatFoxFamilyCitation(familyId, printable)] : undefined;
      return { content: answer.content, citations };
    }
  }

  if (session && isLookupAssociationQuestion(input.question)) {
    const query = buildLookupAutoWebSearchQuery(session, input.question);
    return runAssociationDeliverBranch(query);
  }

  if (input.planTools && !isWorkflowCommand) {
    const query = session
      ? buildLookupAutoWebSearchQuery(session, input.question)
      : buildLookupAnalystWebSearchQuery(input.question, session, messages);
    return runResearchSynthesisBranch(query);
  }

  if (session) {
    if (isLookupStandaloneAnalystTopic(input.question, messages)) {
      const query = buildLookupAnalystWebSearchQuery(input.question, session, messages);
      if (isLookupArticleWebSynthesisQuestion(input.question)) {
        return runArticleWebSynthesisBranch({
          question: input.question,
          opener: () => formatLookupStandaloneAnalystOpener(input.question, session, messages),
          query,
          session,
          indicatorValue: undefined,
          topicLabel: conversationTopicLabel(input.question, messages),
          webSearch: input.webSearch,
          synthesizeWebArticles: input.synthesizeWebArticles,
          newToolStepId: input.newToolStepId,
        });
      }
      if (
        shouldRunAgentResearchTools(input.question, {
          surface: "analyst_ide",
          lookupSession: session,
          messages,
        })
      ) {
        return runResearchSynthesisBranch(query);
      }
      return runLookupWebBranch(
        () => assembleLookupStandaloneAnalystWebReply(input.question, session, messages),
        query
      );
    }

    if (isLookupPublicWebQuestion(input.question)) {
      const query = buildLookupAutoWebSearchQuery(session, input.question);
      return runLookupWebBranch(() => assembleLookupPublicWebReply(session), query);
    }

    if (
      isLookupArticleResearchQuestion(input.question) &&
      !isLookupStandaloneAnalystTopic(input.question, messages)
    ) {
      const query = buildLookupAutoWebSearchQuery(session, input.question);
      return runArticleWebSynthesisBranch({
        question: input.question,
        opener: () => assembleLookupArticleWebReply(session, input.question),
        query,
        session,
        indicatorValue: session.normalizedValue,
        webSearch: input.webSearch,
        synthesizeWebArticles: input.synthesizeWebArticles,
        newToolStepId: input.newToolStepId,
      });
    }

    if (isLookupCveQuestion(input.question) && shouldRunAgentResearchTools(input.question, { surface: "analyst_ide", lookupSession: session, messages })) {
      const query = buildLookupAutoWebSearchQuery(session, input.question);
      return runResearchSynthesisBranch(query);
    }

    if (
      shouldRunAgentResearchTools(input.question, {
        surface: "analyst_ide",
        lookupSession: session,
        messages,
      }) &&
      isLookupSessionScopedQuestion(input.question, session) &&
      !isLookupStandaloneAnalystTopic(input.question, messages)
    ) {
      const query = buildLookupAutoWebSearchQuery(session, input.question);
      return runResearchSynthesisBranch(query);
    }
  }

  if (isLookupStandaloneAnalystTopic(input.question, messages)) {
    const query = buildLookupAnalystWebSearchQuery(input.question, session, messages);
    if (isLookupArticleWebSynthesisQuestion(input.question)) {
      return runArticleWebSynthesisBranch({
        question: input.question,
        opener: () => formatLookupStandaloneAnalystOpener(input.question, session, messages),
        query,
        session,
        indicatorValue: undefined,
        topicLabel: conversationTopicLabel(input.question, messages),
        webSearch: input.webSearch,
        synthesizeWebArticles: input.synthesizeWebArticles,
        newToolStepId: input.newToolStepId,
      });
    }
    if (shouldRunAgentResearchTools(input.question, { surface: "analyst_ide", lookupSession: session, messages })) {
      return runResearchSynthesisBranch(query);
    }
    return runLookupWebBranch(
      () => assembleLookupStandaloneAnalystWebReply(input.question, session, messages),
      query
    );
  }

  if (!session) {
    return { content };
  }

  if (
    isLookupAutoWebSearchQuestion(input.question) &&
    !content.includes("Lookup only includes")
  ) {
    const query = buildLookupAutoWebSearchQuery(session, input.question);
    try {
      const wsResult = await input.webSearch(query);
      if (wsResult.ok) {
        return {
          content: `${content}\n\n**External references**`,
          citations: wsResult.citations,
          toolSteps: [
            {
              id: input.newToolStepId(),
              label: "Web search",
              detail: query,
            },
          ],
        };
      }
    } catch {
      // Keep vendor-only reply.
    }
  }

  return { content };
}

export function webSearchFollowUpContent(result: {
  message?: string;
  citations?: AgentWebCitation[];
}): string | undefined {
  if (result.citations?.length) {
    return "I summarized what the public sources report — want me to dig into any citation or related IOC next?";
  }
  return result.message;
}

const LEGACY_WEB_DUMP_RE =
  /\n*(?:\*\*External references\*\*[\s\S]*|Web search \(deterministic\) for[\s\S]*)$/i;

const LOOKUP_REFUSAL_RE = /^Lookup only includes[\s\S]*?(?:\n\n|$)/im;

const LEGACY_URL_LINE_RE = /^\s*\d+\.\s+\*\*(.+?)\*\*\s*\n\s*(https?:\/\/\S+)/gm;

export function extractLegacyWebCitations(content: string): AgentWebCitation[] {
  const citations: AgentWebCitation[] = [];
  for (const match of content.matchAll(LEGACY_URL_LINE_RE)) {
    citations.push({
      title: match[1]?.trim() ?? "External reference",
      url: match[2]?.trim() ?? "",
    });
  }
  return citations.filter((row) => row.url.length > 0);
}

export function stripLegacyWebDumpFromContent(content: string): string {
  const hadDump = LEGACY_WEB_DUMP_RE.test(content);
  let next = content.replace(LEGACY_WEB_DUMP_RE, "").trim();
  if (hadDump) {
    next = next.replace(LOOKUP_REFUSAL_RE, "").trim();
  }
  return next;
}
