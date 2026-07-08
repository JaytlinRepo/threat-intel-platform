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
import { isLookupSessionScopedQuestion } from "./lookup-session-scope";
import {
  assembleLookupArticleWebReply,
  assembleLookupAssociationWebReply,
  assembleLookupCveWebReply,
  assembleLookupPublicWebReply,
  buildLookupAutoWebSearchQuery,
  formatLookupOpenResearchReply,
  isLookupArticleResearchQuestion,
  isLookupAssociationQuestion,
  isLookupAutoWebSearchQuestion,
  isLookupCveQuestion,
  isLookupPublicWebQuestion,
} from "./lookup-indicator-analysis";
import {
  runResearchDeliverLoop,
  researchToolSteps,
} from "./loop/research-loop";
import { shouldRunAgentResearchTools } from "./research-tools/run-research-tools";
import type { AgentResearchBundle } from "./research-tools/types";
import type { AgentLookupResearchContext } from "./lookup-research-context";
import { joinAgentSections } from "./reply-presentation";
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

export async function enrichLookupAgentDeliverReply(input: {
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
  newToolStepId: () => string;
}): Promise<{
  content: string;
  citations?: AgentWebCitation[];
  toolSteps?: AgentToolStep[];
}> {
  const session = input.research?.activeSession;
  const messages = input.messages ?? [];
  const content = resolveLookupDeliverBaseContent({
    question: input.question,
    baseContent: input.baseContent,
    research: input.research,
    messages,
  });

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
    const opener =
      isSessionScoped && !isStandalone
        ? joinAgentSections(
            `Here's what I can pull together on **${session!.normalizedValue}** from this lookup session.`,
            session!.vendorSourceCount === 0
              ? "Run **refresh enrichment** if vendor data is stale — scores and claims come from configured sources."
              : undefined
          )
        : formatLookupStandaloneAnalystOpener(input.question, session, messages);

    const loopResult = await runResearchDeliverLoop({
      question: input.question,
      initialWebQuery: query,
      researchContext,
      webSearch: input.webSearch,
      newToolStepId: input.newToolStepId,
    });
    const bundle = loopResult.bundle;

    let body = "";
    if (bundle.claims.length > 0 && input.synthesizeResearch) {
      const synthesized = await input.synthesizeResearch({
        question: input.question,
        bundle,
      });
      body = synthesized.prose;
    } else if (bundle.claims.length > 0) {
      body = bundle.claims.map((claim) => `• ${claim.fact}`).join("\n");
    } else {
      body = formatLookupStandaloneAnalystReply(input.question, session, messages)
        .replace(opener, "")
        .trim();
    }

    const assembleContent = () =>
      joinAgentSections(
        opener,
        body,
        loopResult.webCitations.length > 0 ? "**From the open web**" : undefined
      );

    return {
      content: assembleContent(),
      citations: loopResult.webCitations.length > 0 ? loopResult.webCitations : undefined,
      toolSteps: loopResult.toolSteps.length ? loopResult.toolSteps : undefined,
    };
  };

  if (session) {
    if (isLookupStandaloneAnalystTopic(input.question, messages)) {
      const query = buildLookupAnalystWebSearchQuery(input.question, session, messages);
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

    if (isLookupAssociationQuestion(input.question)) {
      const query = buildLookupAutoWebSearchQuery(session, input.question);
      return runLookupWebBranch(
        () => assembleLookupAssociationWebReply(session, input.research!),
        query
      );
    }

    if (
      isLookupArticleResearchQuestion(input.question) &&
      !isLookupStandaloneAnalystTopic(input.question, messages)
    ) {
      const query = buildLookupAutoWebSearchQuery(session, input.question);
      return runLookupWebBranch(
        () => assembleLookupArticleWebReply(session, input.question),
        query
      );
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
    return "Found public references — open the links below and verify against your evidence.";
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
