// Enterprise investigation agent replies — deterministic routing (see lib/ai/agent-contract.ts).

import type {
  AgentMessage,
  AgentPageContext,
  AgentProposedAction,
} from "./types";
import type { AgentContextMaterial } from "./context-material";
import { tryCveLinkAgentResponse } from "./cve-link-respond";
import { parseNavigationIntent, plansIndicatorOpen } from "./navigation";
import {
  augmentContextWithThreadFocus,
  buildThreadFocus,
  isIndicatorScopedQuestion,
  type AgentThreadFocus,
} from "./session-memory";
import {
  matchPlatformHelp,
  platformHelpToActions,
} from "./platform-help";
import { resolveProductivityNavigation } from "./productivity-routes";
import {
  ADMIN_REQUEST_REFUSAL,
} from "./out-of-scope";
import { evaluateAgentChatGuardrails, formatResearchAssistHintReply } from "./chat-guardrails";
import { buildLookupAgentReply } from "./lookup-respond";
import { planAgentTools } from "./orchestrate";
import { contextGrounding } from "./context";
import { indicatorTabLabel, parseIndicatorTab } from "@/lib/indicator-detail-tabs";
import type { AgentLookupResearchContext } from "./lookup-research-context";
import {
  formatIreWorkspaceSummary,
  isIreListQuestion,
  type AgentIreWorkspaceContext,
} from "./ire-research-context";
import type { Indicator } from "@/lib/types";

function navigateAction(href: string, label: string): AgentProposedAction {
  return {
    id: `act_nav_${Math.random().toString(36).slice(2, 10)}`,
    kind: "navigate",
    label,
    payload: { href },
  };
}

function refusalReply(content: string): Pick<AgentMessage, "content"> {
  return { content };
}

function actionToChatLine(action: AgentProposedAction): string {
  switch (action.kind) {
    case "open_entity": {
      const tab = action.payload.tab ? parseIndicatorTab(action.payload.tab) : null;
      const valueMatch = action.label.match(/^Open (.+?)(?: · |$)/);
      const value = valueMatch?.[1] ?? "that indicator";
      if (tab) {
        return `Opening ${value} on the ${indicatorTabLabel(tab)} tab.`;
      }
      return `Opening ${value}.`;
    }
    case "run_search": {
      const tabName = (action.payload.tab ?? "").split("/").pop() ?? "indicators";
      if (action.detail) {
        return `Looking up ${tabName} matching ${action.detail}.`;
      }
      return `Running a search on ${tabName}.`;
    }
    case "navigate":
      return action.label.replace(/^Go to /i, "Taking you to ") + ".";
    case "generate_report": {
      const valueMatch = action.label.match(/^Generate report for (.+)$/);
      return valueMatch
        ? `Putting together a report for ${valueMatch[1]}.`
        : "I can put together a report for this indicator.";
    }
    case "create_case":
      return action.label.endsWith(".") ? action.label : `${action.label}.`;
    case "submit_indicator":
      return action.payload.value
        ? `Open submission for ${action.payload.value}?`
        : "Open the indicator submission flow?";
    case "enrich_indicator": {
      const valueMatch = action.label.match(/^Enrich (.+)$/);
      const value = valueMatch?.[1] ?? "this indicator";
      return `Run vendor enrichment on ${value}?`;
    }
    case "web_search": {
      const query = action.payload.query ?? action.detail ?? "this topic";
      return `Search the web for ${query}?`;
    }
    case "ire_create":
    case "ire_rename":
    case "ire_update_note":
    case "ire_delete":
    case "ire_add_entity":
    case "ire_select":
      return action.label.endsWith(".") || action.label.endsWith("?")
        ? action.label
        : `${action.label}?`;
    default:
      return action.label.endsWith(".") ? action.label : `${action.label}.`;
  }
}

function agentReplyFromActions(actions: AgentProposedAction[]): string {
  const line = actionToChatLine(actions[0]);
  if (actions.length > 1) {
    return `${line} A couple more steps below if you need them.`;
  }
  return line;
}

function isContextQuestion(question: string): boolean {
  const lower = question.toLowerCase();
  return (
    /\bwhere am i\b/.test(lower) ||
    /\bwhat am i (looking at|viewing|working on|seeing)\b/.test(lower) ||
    /\bwhat('s| is) (this|on screen|here|in view|this (page|view|screen))\b/.test(lower) ||
    /\bwhat do you see\b/.test(lower) ||
    /\bexplain (this|the) (page|view|screen)\b/.test(lower) ||
    /\bwhat (can|could) i do\b/.test(lower) ||
    /\bwhat am i able to do\b/.test(lower) ||
    /\bwhat page am i on\b/.test(lower) ||
    /\b(current (page|view|context)|describe (this|where i am))\b/.test(lower)
  );
}

function describeCurrentContext(
  ctx: AgentPageContext,
  ire?: AgentIreWorkspaceContext | null
): string {
  const working = ctx.focusMaterial ?? ctx.caseMaterial;
  const materialLine = working
    ? `\n\n**On screen:** ${working.headline.replace(/\*\*/g, "")}${working.detail ? ` — ${working.detail}` : ""}`
    : "";
  const filterLine = ctx.workbenchQuery
    ? `\n\n**Workbench filter:** \`${ctx.workbenchQuery}\``
    : "";
  const researchLine = ctx.desktopResearchMaterial
    ? `\n\n**Desktop research tab (shared with agent):**\n${ctx.desktopResearchMaterial}`
    : "";
  const ireLine =
    ctx.surface === "ire" && ire
      ? `\n\n${formatIreWorkspaceSummary(ire)}`
      : "";
  return `${ctx.narrative}${materialLine}${filterLine}${researchLine}${ireLine}`;
}

function groundedContextReply(
  question: string,
  ctx: AgentPageContext
): Pick<AgentMessage, "content" | "proposedActions"> {
  const lower = question.toLowerCase();
  const wantsWeb =
    lower.includes("internet") ||
    lower.includes("web") ||
    lower.includes("news") ||
    lower.includes("cve") ||
    lower.includes("latest");

  const webNote = wantsWeb
    ? " I can run a **web search** tool for cited external advisories — approve the proposed step."
    : "";

  const working = ctx.focusMaterial ?? ctx.caseMaterial;
  const materialLine = working
    ? `\n\nI can see **${working.headline.replace(/\*\*/g, "")}**${working.detail ? ` (${working.detail})` : ""}.`
    : "";

  const tail = working
    ? "\n\nThat's what I have on this item right now. I can also open detail tabs, enrich, or build a report."
    : "\n\nI can search, open views, enrich, submit IOCs, or pull reports — or tell me what you're looking at.";

  return {
    content: `${ctx.narrative}${materialLine}${webNote}${tail}`,
  };
}

function tryInformationalReply(
  question: string,
  ctx: AgentPageContext,
  material: AgentContextMaterial | undefined,
  options?: { skipGrounded?: boolean; ireWorkspace?: AgentIreWorkspaceContext | null }
): Pick<AgentMessage, "content" | "proposedActions"> | null {
  if (isContextQuestion(question)) {
    return { content: describeCurrentContext(ctx, options?.ireWorkspace) };
  }

  if (
    options?.ireWorkspace &&
    (isIreListQuestion(question) ||
      (ctx.surface === "ire" &&
        /\b(what('s| is) in|list|show|contents)\b/i.test(question) &&
        /\b(ire|directory|notes|workspace)\b/i.test(question)))
  ) {
    return { content: formatIreWorkspaceSummary(options.ireWorkspace) };
  }

  const help = matchPlatformHelp(question);
  if (help) {
    const actions = platformHelpToActions(help);
    return {
      content: help.answer,
      proposedActions: actions?.map((action) => ({ ...action, status: "pending" as const })),
    };
  }

  if (material) {
    const cveAnswer = tryCveLinkAgentResponse(question, ctx, material);
    if (cveAnswer) {
      return { content: cveAnswer };
    }
  }

  if (options?.skipGrounded) {
    return null;
  }

  const working = ctx.focusMaterial ?? ctx.caseMaterial;
  if (working || isIndicatorScopedQuestion(question)) {
    return groundedContextReply(question, ctx);
  }

  return null;
}

function isNavigationOnlyResponse(actions: AgentProposedAction[]): boolean {
  if (actions.length === 0) return false;
  return actions.every(
    (action) =>
      action.kind === "open_entity" || action.kind === "navigate" || action.kind === "run_search"
  );
}

function mergeReplyContent(
  informational: Pick<AgentMessage, "content"> | null,
  actionLine: string
): string {
  if (!informational?.content) return actionLine;
  if (!actionLine) return informational.content;
  return `${informational.content}\n\n${actionLine}`;
}

function agentResponse(actions: AgentProposedAction[], ctx: AgentPageContext): string {
  if (actions.length === 0) {
    const ground = contextGrounding(ctx);
    const hint = ground
      ? `${ground} Try searching, starting a case, submitting an IOC, enriching, or pulling a report.`
      : "Not sure what to do with that. Try searching, opening a view, starting a case, submitting an IOC, enriching, or pulling a report.";
    return hint;
  }
  return agentReplyFromActions(actions);
}

function agentActions(
  question: string,
  ctx: AgentPageContext,
  indicators: Array<Pick<Indicator, "id" | "type" | "value">>,
  threadFocus: AgentThreadFocus,
  material?: AgentContextMaterial,
  ireWorkspace?: AgentIreWorkspaceContext | null
) {
  return planAgentTools({
    question,
    context: ctx,
    indicators,
    material,
    threadFocus,
    ireWorkspace,
  });
}

export function buildAgentReply(input: {
  question: string;
  context: AgentPageContext;
  indicators?: Array<
    Pick<Indicator, "id" | "type" | "value"> &
      Partial<
        Pick<
          Indicator,
          | "state"
          | "activityClass"
          | "internalObservation"
          | "internalBypassed"
          | "threatGroupIds"
          | "tags"
        >
      >
  >;
  material?: AgentContextMaterial;
  messages?: AgentMessage[];
  lookupResearch?: AgentLookupResearchContext | null;
  ireWorkspace?: AgentIreWorkspaceContext | null;
}): Pick<AgentMessage, "content" | "proposedActions" | "toolSteps"> {
  if (input.context.surface === "analyst_ide" || input.context.surface === "enterprise_lookup") {
    // Tenant inventory is handed in ONLY on the enterprise surface. The
    // standalone Lookup product (analyst_ide) is tenant-blind by design — it
    // must never even receive the tenant's indicators, so it gets no
    // environment at all (structural isolation, not just a downstream gate).
    const environment =
      input.context.surface === "enterprise_lookup" && input.indicators
        ? {
            indicators: input.indicators,
            threatGroups: input.material?.threatGroups,
            evidence: input.material?.evidence,
            sources: input.material?.sources,
            dispositions: input.material?.dispositions,
          }
        : null;
    return buildLookupAgentReply({
      question: input.question,
      context: input.context,
      research: input.lookupResearch,
      messages: input.messages,
      environment,
    });
  }

  const indicators = input.indicators ?? [];
  const threadFocus = buildThreadFocus(input.messages ?? [], indicators, input.material);
  const openingIndicator = plansIndicatorOpen(
    input.question,
    input.context,
    indicators,
    threadFocus
  );
  const context = openingIndicator
    ? input.context
    : augmentContextWithThreadFocus(
        input.context,
        input.question,
        threadFocus,
        input.material
      );

  const guardrails = evaluateAgentChatGuardrails(input.question, {
    surface: input.context.surface,
  });
  if (guardrails.kind === "refusal") {
    return refusalReply(guardrails.content);
  }
  if (guardrails.kind === "ability_inquiry" || guardrails.kind === "small_talk") {
    return { content: guardrails.content };
  }

  const productivity = resolveProductivityNavigation(input.question);
  if (productivity === "admin-blocked") {
    return refusalReply(ADMIN_REQUEST_REFUSAL);
  }

  let orchestration = agentActions(
    input.question,
    context,
    indicators,
    threadFocus,
    input.material,
    input.ireWorkspace
  );

  let proposedActions = orchestration.actions.map((action) => ({
    ...action,
    status: "pending" as const,
  }));
  const toolSteps = orchestration.toolSteps;

  const navigationOnly = isNavigationOnlyResponse(proposedActions);
  const skipDescriptionWithAction =
    openingIndicator ||
    navigationOnly ||
    proposedActions.some((action) =>
      [
        "enrich_indicator",
        "generate_report",
        "create_case",
        "submit_indicator",
        "web_search",
        "ire_create",
        "ire_rename",
        "ire_update_note",
        "ire_delete",
        "ire_add_entity",
        "ire_select",
      ].includes(action.kind)
    );

  const informational = tryInformationalReply(
    input.question,
    context,
    input.material,
    { skipGrounded: skipDescriptionWithAction, ireWorkspace: input.ireWorkspace }
  );

  if (proposedActions.length > 0) {
    const actionLine = agentReplyFromActions(proposedActions);

    return {
      content: skipDescriptionWithAction
        ? actionLine
        : mergeReplyContent(informational, actionLine),
      proposedActions,
      toolSteps,
    };
  }

  if (informational) {
    return { ...informational, toolSteps: toolSteps.length ? toolSteps : undefined };
  }

  const researchHint = formatResearchAssistHintReply(input.question);
  if (researchHint) {
    return { content: researchHint, toolSteps: toolSteps.length ? toolSteps : undefined };
  }

  return {
    content: agentResponse([], context),
    toolSteps: toolSteps.length ? toolSteps : undefined,
  };
}
