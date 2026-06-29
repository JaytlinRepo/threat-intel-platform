import type {
  AgentChatMode,
  AgentMessage,
  AgentPageContext,
  AgentProposedAction,
} from "./types";
import type { AgentContextMaterial } from "./context-material";
import { tryCveLinkAgentResponse } from "./cve-link-respond";
import { hasNavigationIntent } from "./app-routes";
import { parseNavigationIntent } from "./navigation";
import { parseWorkflowIntent } from "./workflow-intent";
import {
  augmentContextWithThreadFocus,
  buildThreadFocus,
  type AgentThreadFocus,
} from "./session-memory";
import {
  matchPlatformHelp,
  platformHelpToActions,
  isAdminOrBackendQuestion,
} from "./platform-help";
import { resolveProductivityNavigation } from "./productivity-routes";
import {
  ADMIN_REQUEST_REFUSAL,
  HARMFUL_REQUEST_REFUSAL,
  IMPLEMENTATION_REQUEST_REFUSAL,
  isHarmfulQuestion,
  isImplementationQuestion,
} from "./out-of-scope";
import { contextGrounding } from "./context";
import { indicatorTabLabel, parseIndicatorTab } from "@/lib/indicator-detail-tabs";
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
    default:
      return action.label.endsWith(".") ? action.label : `${action.label}.`;
  }
}

function promptFromActions(actions: AgentProposedAction[]): string {
  const line = actionToChatLine(actions[0]);
  const question = line.endsWith(".") ? `${line.slice(0, -1)}?` : line;
  if (actions.length > 1) {
    return `${question} I have ${actions.length - 1} more step${actions.length > 2 ? "s" : ""} lined up too.`;
  }
  return question;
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
    /\bwhat am i (looking at|viewing|working on)\b/.test(lower) ||
    /\bwhat('s| is) (this|on screen|here|in view)\b/.test(lower) ||
    /\bwhat (can|could) i do\b/.test(lower) ||
    /\bwhat am i able to do\b/.test(lower) ||
    /\bwhat page am i on\b/.test(lower) ||
    /\b(current (page|view|context)|describe (this|where i am))\b/.test(lower)
  );
}

function describeCurrentContext(ctx: AgentPageContext): string {
  const working = ctx.focusMaterial ?? ctx.caseMaterial;
  const materialLine = working
    ? `\n\n**On screen:** ${working.headline.replace(/\*\*/g, "")}${working.detail ? ` — ${working.detail}` : ""}`
    : "";
  const filterLine = ctx.workbenchQuery
    ? `\n\n**Workbench filter:** \`${ctx.workbenchQuery}\``
    : "";
  return `${ctx.narrative}${materialLine}${filterLine}`;
}

function askResponse(question: string, ctx: AgentPageContext): Pick<AgentMessage, "content" | "proposedActions"> {
  const help = matchPlatformHelp(question);
  if (help) {
    const actions = platformHelpToActions(help);
    return {
      content: help.answer,
      proposedActions: actions?.map((action) => ({ ...action, status: "pending" as const })),
    };
  }

  const lower = question.toLowerCase();
  const wantsWeb =
    lower.includes("internet") ||
    lower.includes("web") ||
    lower.includes("news") ||
    lower.includes("cve") ||
    lower.includes("latest");

  const webNote = wantsWeb
    ? " I don't have live web search hooked up yet — just what's in the platform for now."
    : "";

  const working = ctx.focusMaterial ?? ctx.caseMaterial;
  const materialLine = working
    ? `\n\nI can see **${working.headline.replace(/\*\*/g, "")}**${working.detail ? ` (${working.detail})` : ""}.`
    : "";

  return {
    content: `${ctx.narrative}${materialLine}${webNote}\n\nI don't have a full answer for that yet, but I can walk through what's here or take you somewhere else. Flip to **Agent** if you want me to act.`,
  };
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
  threadFocus: AgentThreadFocus
): AgentProposedAction[] {
  const navigation = parseNavigationIntent(question, ctx, indicators, threadFocus);
  if (navigation.length > 0) return navigation;

  return parseWorkflowIntent(question, ctx, indicators, threadFocus);
}

export function buildAgentReply(input: {
  question: string;
  mode: AgentChatMode;
  context: AgentPageContext;
  indicators?: Array<Pick<Indicator, "id" | "type" | "value">>;
  material?: AgentContextMaterial;
  messages?: AgentMessage[];
}): Pick<AgentMessage, "content" | "proposedActions"> {
  const indicators = input.indicators ?? [];
  const threadFocus = buildThreadFocus(input.messages ?? [], indicators, input.material);
  const context = augmentContextWithThreadFocus(
    input.context,
    input.question,
    threadFocus,
    input.material
  );
  const navigation = parseNavigationIntent(input.question, context, indicators, threadFocus);

  if (isHarmfulQuestion(input.question)) {
    return refusalReply(HARMFUL_REQUEST_REFUSAL);
  }

  if (isImplementationQuestion(input.question)) {
    return refusalReply(IMPLEMENTATION_REQUEST_REFUSAL);
  }

  if (
    isAdminOrBackendQuestion(input.question) &&
    (hasNavigationIntent(input.question) || /\b(how|what|where|explain)\b/i.test(input.question))
  ) {
    return refusalReply(ADMIN_REQUEST_REFUSAL);
  }

  const productivity = resolveProductivityNavigation(input.question);
  if (productivity === "admin-blocked") {
    return refusalReply(ADMIN_REQUEST_REFUSAL);
  }

  if (input.mode === "ask") {
    if (isContextQuestion(input.question)) {
      return {
        content: describeCurrentContext(context),
      };
    }
    if (productivity) {
      const action = navigateAction(productivity.href, productivity.label);
      return {
        content: promptFromActions([action]),
        proposedActions: [{ ...action, status: "pending" as const }],
      };
    }
    if (navigation.length > 0) {
      return {
        content: promptFromActions(navigation),
        proposedActions: navigation.map((action) => ({ ...action, status: "pending" as const })),
      };
    }
    if (input.material) {
      const cveAnswer = tryCveLinkAgentResponse(input.question, context, input.material);
      if (cveAnswer) {
        return { content: cveAnswer };
      }
    }
    return askResponse(input.question, context);
  }

  if (input.mode === "agent" && isContextQuestion(input.question)) {
    return {
      content: describeCurrentContext(context),
    };
  }

  const proposedActions = agentActions(input.question, context, indicators, threadFocus).map((action) => ({
    ...action,
    status: "pending" as const,
  }));

  return {
    content: agentResponse(proposedActions, context),
    proposedActions: proposedActions.length > 0 ? proposedActions : undefined,
  };
}
