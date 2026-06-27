import type {
  AgentChatMode,
  AgentMessage,
  AgentPageContext,
  AgentProposedAction,
  AgentToolStep,
} from "./types";
import { entityLabel } from "./context";
import {
  navigationToolDetail,
  parseNavigationIntent,
} from "./navigation";
import type { Indicator } from "@/lib/types";

function newId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function contextToolSteps(ctx: AgentPageContext): AgentToolStep[] {
  const steps: AgentToolStep[] = [
    {
      id: newId("step"),
      label: "Read page context",
      detail: ctx.summary,
    },
  ];
  if (ctx.focus) {
    steps.push({
      id: newId("step"),
      label: `Index ${entityLabel(ctx.focus.kind).toLowerCase()}`,
      detail: `${ctx.focus.kind} · ${ctx.focus.id}`,
    });
  }
  if (ctx.workbenchQuery) {
    steps.push({
      id: newId("step"),
      label: "Read workbench query",
      detail: ctx.workbenchQuery,
    });
  }
  return steps;
}

function askResponse(question: string, ctx: AgentPageContext): string {
  const lower = question.toLowerCase();
  const webHint =
    lower.includes("internet") ||
    lower.includes("web") ||
    lower.includes("news") ||
    lower.includes("cve") ||
    lower.includes("latest");

  const focusLine = ctx.focus
    ? `You are viewing ${entityLabel(ctx.focus.kind)} **${ctx.focus.id}** on ${ctx.surface}.`
    : `You are on **${ctx.surface}**${ctx.workbenchTab ? ` (${ctx.workbenchTab})` : ""}.`;

  const platformLine = ctx.workbenchQuery
    ? ` The workbench filter is "${ctx.workbenchQuery}". I can answer from tenant indicators, evidence, environment observations, and cases scoped to this view.`
    : " I can answer from tenant indicators, evidence, environment observations, cases, and intelligence records.";

  const webLine = webHint
    ? " For open-source context I would query approved web sources (not yet connected in this prototype)."
    : "";

  return `${focusLine}${platformLine}${webLine}\n\n**Your question:** ${question.trim()}\n\nIn **Ask** mode I explain and cite platform data without changing records. I can also navigate you to the right view when you ask — approve the steps below. Switch to **Agent** for hands-on edits and reports.`;
}

function agentActions(
  question: string,
  ctx: AgentPageContext,
  indicators: Array<Pick<Indicator, "id" | "type" | "value">>
): AgentProposedAction[] {
  const navigation = parseNavigationIntent(question, ctx, indicators);
  if (navigation.length > 0) return navigation;

  const lower = question.toLowerCase();
  const actions: AgentProposedAction[] = [];

  if (ctx.focus?.kind === "indicator" && (lower.includes("report") || lower.includes("export"))) {
    actions.push({
      id: newId("act"),
      kind: "generate_report",
      label: "Generate indicator report",
      detail: "Opens the report flow for the focused indicator.",
      payload: { indicatorId: ctx.focus.id },
    });
  }

  return actions.slice(0, 3);
}

function agentResponse(
  question: string,
  ctx: AgentPageContext,
  actions: AgentProposedAction[]
): string {
  const focus = ctx.focus
    ? `I see **${entityLabel(ctx.focus.kind)} ${ctx.focus.id}** in context.`
    : `I am indexed to **${ctx.summary}**.`;

  const navHint =
    actions.some((a) => a.kind === "run_search" || a.kind === "open_entity" || a.kind === "navigate")
      ? " I can run the search and take you to the right page, or open the indicator overlay."
      : "";

  return `${focus}${navHint} In **Agent** mode I can search, navigate, generate reports, and apply analyst-approved edits.\n\n**Request:** ${question.trim()}\n\nReview the proposed steps below. With **Ask first** enabled I wait for your approval before acting.`;
}

export function buildAgentReply(input: {
  question: string;
  mode: AgentChatMode;
  context: AgentPageContext;
  indicators?: Array<Pick<Indicator, "id" | "type" | "value">>;
}): Pick<AgentMessage, "content" | "toolSteps" | "proposedActions"> {
  const indicators = input.indicators ?? [];
  const navigation = parseNavigationIntent(input.question, input.context, indicators);
  const toolSteps = contextToolSteps(input.context);

  if (navigation.length > 0) {
    toolSteps.push({
      id: newId("step"),
      label: "Plan navigation",
      detail: navigationToolDetail(input.question, navigation),
      expanded: true,
    });
  }

  if (input.mode === "ask") {
    if (navigation.length > 0) {
      return {
        content: `I can take you there. **${navigation[0].label}**${navigation.length > 1 ? ` (+${navigation.length - 1} more)` : ""}.\n\nApprove below to navigate, or switch to **Agent** for additional actions.`,
        toolSteps,
        proposedActions: navigation.map((action) => ({ ...action, status: "pending" as const })),
      };
    }
    return {
      content: askResponse(input.question, input.context),
      toolSteps,
    };
  }

  const proposedActions = agentActions(input.question, input.context, indicators).map((action) => ({
    ...action,
    status: "pending" as const,
  }));

  return {
    content: agentResponse(input.question, input.context, proposedActions),
    toolSteps,
    proposedActions: proposedActions.length > 0 ? proposedActions : undefined,
  };
}
