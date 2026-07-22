/**
 * Lookup investigation agent replies — research assistance on lookup sessions only.
 */

import { matchPlatformHelp } from "./platform-help";
import { evaluateAgentChatGuardrails } from "./chat-guardrails";
import { lookupAccountNavToAction, matchLookupAccountNav } from "./lookup-account-nav";
import {
  bulkCollectionHelpReply,
  isBulkCollectionHelpQuestion,
} from "./lookup-agent-rubric";
import type { AgentLookupResearchContext } from "./lookup-research-context";
import {
  buildFeedRecommendationReply,
  matchFeedRecommendationIntent,
} from "./feed-recommend";
import {
  buildTenantEnvironmentReply,
  matchTenantEnvironmentIndicator,
  type TenantEnvironment,
} from "./lookup-environment";
import {
  formatLookupStandaloneAnalystReply,
  isLookupStandaloneAnalystTopic,
} from "./lookup-analyst-research";
import {
  formatLookupOpenResearchReply,
  isLookupDeepAnalysisQuestion,
  isLookupOpenResearchQuestion,
} from "./lookup-indicator-analysis";
import { planAgentTools } from "./orchestrate";
import {
  isBareAffirmative,
  resolveAffirmativeFollowUp,
} from "./lookup-session-scope";
import {
  describeLookupSessionNarrative,
  explainLookupScore,
  formatLookupActionReply,
  isLookupScoreQuestion,
} from "./reply-presentation";
import type { AgentMessage, AgentPageContext } from "./types";

function isLookupContextQuestion(question: string): boolean {
  const lower = question.toLowerCase();
  return (
    /\bwhere am i\b/.test(lower) ||
    /\bwhat am i (looking at|viewing|researching|seeing)\b/.test(lower) ||
    /\bwhat('s| is) (this|on screen|here|in view|this lookup|this (page|view|screen))\b/.test(lower) ||
    /\bwhat do you see\b/.test(lower) ||
    /\bexplain (this|the) (page|view|screen|lookup)\b/.test(lower) ||
    /\bwhat page am i on\b/.test(lower) ||
    /\b(describe (this|where i am|this lookup))\b/.test(lower)
  );
}

export function buildLookupAgentReply(input: {
  question: string;
  context: AgentPageContext;
  research?: AgentLookupResearchContext | null;
  messages?: AgentMessage[];
  environment?: TenantEnvironment | null;
}): Pick<AgentMessage, "content" | "proposedActions" | "toolSteps"> {
  // A bare affirmative ("yes", "go ahead") accepts the assistant's just-offered
  // research pivot. A single-entity offer rewrites to that action so it yields the
  // real reply + proposed action (e.g. a lookup for arosscloud.com) instead of a
  // contentless small-talk acknowledgement. A multi-entity offer is ambiguous, so
  // ask which one before acting rather than silently guessing the first.
  if (isBareAffirmative(input.question)) {
    const followUp = resolveAffirmativeFollowUp(input.messages ?? []);
    if (followUp?.kind === "clarify") {
      return { content: followUp.prompt };
    }
    if (followUp?.kind === "act") {
      input.question = followUp.question;
    }
  }

  const guardrails = evaluateAgentChatGuardrails(input.question, { surface: input.context.surface });
  if (
    guardrails.kind === "refusal" ||
    guardrails.kind === "ability_inquiry" ||
    guardrails.kind === "small_talk"
  ) {
    return { content: guardrails.content };
  }

  // Account operations — "change my password", "where's my billing", "how much
  // is left on my plan". Pull up the right Lookup account page for the user.
  const accountNav = matchLookupAccountNav(input.question);
  if (accountNav) {
    const action = { ...lookupAccountNavToAction(accountNav), status: "pending" as const };
    return {
      content: accountNav.answer,
      proposedActions: [action],
    };
  }

  // "Which feeds should I follow for ransomware?" — recommend the right sources
  // from the curated Feed library. Reading feeds is separate (feed-browse →
  // web_search, which blends subscribed feeds).
  const feedReco = matchFeedRecommendationIntent(input.question);
  if (feedReco) {
    return { content: buildFeedRecommendationReply(feedReco.topic) };
  }

  // Tenant environment awareness — ENTERPRISE surface only. When the analyst
  // names an IOC that's already in their tenant and there's no active session,
  // lead with what we already know about it in *their* environment (verdict,
  // attribution, internal sighting) rather than proposing a fresh lookup. The
  // reply still offers to re-enrich. The standalone Lookup product
  // (analyst_ide) has no tenant inventory and must never surface this.
  if (input.context.surface === "enterprise_lookup" && !input.research?.activeSession) {
    const envIndicator = matchTenantEnvironmentIndicator(input.question, input.environment);
    if (envIndicator) {
      return {
        content: buildTenantEnvironmentReply(envIndicator, input.environment?.threatGroups, {
          evidence: input.environment?.evidence,
          sources: input.environment?.sources,
          dispositions: input.environment?.dispositions,
        }),
      };
    }
  }

  const orchestration = planAgentTools({
    question: input.question,
    context: input.context,
    indicators: [],
    lookupResearch: input.research,
  });

  // The Lookup deliver path runs web search autonomously, so don't also
  // surface a redundant "Search the web" proposal for the analyst to approve.
  const actions = orchestration.actions
    .filter((action) => action.kind !== "web_search")
    .map((action) => ({
      ...action,
      status: "pending" as const,
    }));

  if (actions.length > 0) {
    return {
      content: formatLookupActionReply(actions, input.research),
      proposedActions: actions,
      toolSteps: orchestration.toolSteps,
    };
  }

  // "How do I make a collection?" with no specific IOCs — explain it. (A list
  // of IOCs would have produced a create action above.)
  if (isBulkCollectionHelpQuestion(input.question)) {
    return { content: bulkCollectionHelpReply() };
  }

  if (isLookupStandaloneAnalystTopic(input.question, input.messages ?? [])) {
    return {
      content: formatLookupStandaloneAnalystReply(
        input.question,
        input.research?.activeSession,
        input.messages ?? []
      ),
    };
  }

  const help = matchPlatformHelp(input.question);
  if (help && (help.topicId === "verdict-scoring" || help.topicId === "enrichment" || help.topicId === "agent-permissions")) {
    if (help.topicId === "verdict-scoring" && input.research?.activeSession) {
      return { content: explainLookupScore(input.research.activeSession) };
    }
    return { content: help.answer };
  }

  if (input.research?.activeSession) {
    if (isLookupScoreQuestion(input.question) && /\b(score|scoring|severity)\b/i.test(input.question)) {
      return { content: explainLookupScore(input.research.activeSession) };
    }

    if (
      isLookupOpenResearchQuestion(input.question) ||
      isLookupDeepAnalysisQuestion(input.question) ||
      isLookupContextQuestion(input.question)
    ) {
      return {
        content: formatLookupOpenResearchReply(
          input.research.activeSession,
          input.research,
          input.question
        ),
      };
    }

    return {
      content: formatLookupOpenResearchReply(
        input.research.activeSession,
        input.research,
        input.question
      ),
    };
  }

  return {
    content: describeLookupSessionNarrative(input.research),
  };
}

export {
  isLookupStandaloneAnalystTopic,
  isLookupThreatActorQuestion,
  formatLookupStandaloneAnalystReply,
} from "./lookup-analyst-research";

export {
  isLookupAssociationQuestion,
  isLookupArticleResearchQuestion,
  isLookupAutoWebSearchQuestion,
  isLookupCveQuestion,
  isLookupDeepAnalysisQuestion,
  isLookupIndicatorInquiry,
  isLookupOpenResearchQuestion,
  isLookupPublicWebQuestion,
  isLookupVerdictJudgmentQuestion,
} from "./lookup-indicator-analysis";
