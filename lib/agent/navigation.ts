import type { EntityKind } from "@/lib/entity-overlay-paths";
import { entityLabel } from "@/lib/agent/context";
import {
  detectWorkbenchTab,
  hasNavigationIntent,
  resolveAppNavigation,
  resolveEnterpriseLookupIocNavigation,
  shouldUseWorkbenchSearch,
} from "@/lib/agent/app-routes";
import type { AgentPageContext, AgentProposedAction } from "@/lib/agent/types";
import {
  type AgentThreadFocus,
  isIndicatorAnalysisFollowUp,
  referencesDeicticIndicator,
  resolveSessionIndicator,
} from "@/lib/agent/session-memory";
import { DOMAIN_RE, HASH_RE, INDICATOR_ID_RE, IP_RE, resolveIndicatorFromText } from "@/lib/agent/indicator-resolve";

function newId(): string {
  return `act_${Math.random().toString(36).slice(2, 10)}`;
}

export {
  detectWorkbenchTab,
  hasNavigationIntent,
  shouldUseWorkbenchSearch,
  resolveAppNavigation,
  resolveEnterpriseLookupIocNavigation,
} from "@/lib/agent/app-routes";
export { resolveIndicatorFromText } from "@/lib/agent/indicator-resolve";

import {
  interpret,
  renderQuery,
} from "@/lib/search-query";
import type { Indicator } from "@/lib/types";
import {
  indicatorTabLabel,
  type IndicatorTab,
} from "@/lib/indicator-detail-tabs";

function searchNavigationAction(question: string): AgentProposedAction | null {
  const interpretation = interpret(question);
  const rendered = renderQuery(interpretation.query);
  if (!rendered) return null;

  const tab = detectWorkbenchTab(question);
  const tabLabel = tab.split("/").pop() ?? "indicators";

  return {
    id: newId(),
    kind: "run_search",
    label: `Run workbench search on ${tabLabel}`,
    detail: rendered,
    payload: { query: rendered, tab },
  };
}

function detectIndicatorTab(question: string): IndicatorTab | null {
  const lower = question.toLowerCase();
  // "generate report" / "build a report" is workflow — not the Reports tab.
  const reportGeneration =
    /\b(generate|build|pull|create|export)\b/.test(lower) && /\breports?\b/.test(lower);
  if (/\breports?\b/.test(lower) && !reportGeneration) return "reports";
  if (/\b(intel|intelligence)\b/.test(lower)) return "intelligence";
  if (/\b(insights?|analytics|metrics)\b/.test(lower)) return "insights";
  if (/\b(activity|audit trail)\b/.test(lower)) return "activity";
  if (/\bassociations?\b/.test(lower)) return "associations";
  if (/\bsplunk\b/.test(lower)) return "splunk";
  if (/\b(summary|overview)\b/.test(lower) && !reportGeneration) return "overview";
  return null;
}

function wantsIndicatorOpen(question: string, indicator: Pick<Indicator, "value">): boolean {
  if (isIndicatorAnalysisFollowUp(question)) return false;
  const lower = question.toLowerCase();
  return (
    IP_RE.test(question) ||
    HASH_RE.test(question) ||
    INDICATOR_ID_RE.test(question) ||
    DOMAIN_RE.test(question) ||
    /\b(open|show|view|pull up|pull it up|bring up|see|look at|go to)\b/i.test(question) ||
    referencesDeicticIndicator(question) ||
    lower.includes(indicator.value.toLowerCase())
  );
}

/** User wants to open an indicator — not ask for analysis yet. */
export function plansIndicatorOpen(
  question: string,
  ctx: AgentPageContext,
  indicators: Array<Pick<Indicator, "id" | "type" | "value">>,
  threadFocus: AgentThreadFocus = {}
): boolean {
  if (isIndicatorAnalysisFollowUp(question)) return false;
  const indicator = resolveSessionIndicator(question, ctx, indicators, threadFocus);
  const indicatorTab = detectIndicatorTab(question);
  if (!indicator) return false;
  return (
    wantsIndicatorOpen(question, indicator) ||
    Boolean(indicatorTab) ||
    referencesDeicticIndicator(question)
  );
}

export function parseNavigationIntent(
  question: string,
  ctx: AgentPageContext,
  indicators: Array<Pick<Indicator, "id" | "type" | "value">>,
  threadFocus: AgentThreadFocus = {}
): AgentProposedAction[] {
  const actions: AgentProposedAction[] = [];

  // Analysis follow-ups ("tell me about it") keep thread focus for research —
  // they must not re-emit open_entity.
  if (isIndicatorAnalysisFollowUp(question)) {
    return [];
  }

  // Personal research Lookup — "look up / research this IOC".
  // Off Lookup: also probe inventory and offer open-if-present (research still first).
  // On Lookup: research only — no inventory probe.
  const researchLookup = resolveEnterpriseLookupIocNavigation(question);
  if (researchLookup) {
    const proposed: AgentProposedAction[] = [
      {
        id: newId(),
        kind: "navigate",
        label: researchLookup.label,
        detail: "Personal research — not inventory",
        payload: { href: researchLookup.href },
      },
    ];

    if (ctx.surface !== "enterprise_lookup") {
      const inventoryHit = resolveIndicatorFromText(question, indicators);
      if (inventoryHit) {
        proposed.push({
          id: newId(),
          kind: "open_entity",
          label: `Open ${inventoryHit.value} in inventory`,
          detail: "Already in your tenant inventory",
          payload: { kind: "indicator", id: inventoryHit.id },
        });
      }
    }

    return proposed.slice(0, 3);
  }

  const indicator = resolveSessionIndicator(question, ctx, indicators, threadFocus);
  const indicatorTab = detectIndicatorTab(question);

  if (
    indicator &&
    (wantsIndicatorOpen(question, indicator) || indicatorTab || referencesDeicticIndicator(question))
  ) {
    const tab = indicatorTab ?? undefined;
    actions.push({
      id: newId(),
      kind: "open_entity",
      label: tab
        ? `Open ${indicator.value} · ${indicatorTabLabel(tab)} tab`
        : `Open indicator ${indicator.value}`,
      detail: `${indicator.type} · ${indicator.id}${tab ? ` · ${tab}` : ""}`,
      payload: {
        kind: "indicator",
        id: indicator.id,
        ...(tab ? { tab } : {}),
      },
    });
    return actions;
  }

  const appNav = resolveAppNavigation(question);
  if (appNav) {
    return [
      {
        id: newId(),
        kind: "navigate",
        label: appNav.label,
        payload: { href: appNav.href },
      },
    ];
  }

  if (hasNavigationIntent(question) && shouldUseWorkbenchSearch(question)) {
    const searchAction = searchNavigationAction(question);
    if (searchAction) {
      actions.push(searchAction);
    }
  }

  if (actions.length === 0 && hasNavigationIntent(question)) {
    if (ctx.focus) {
      actions.push({
        id: newId(),
        kind: "navigate",
        label: `Open full view for ${entityLabel(ctx.focus.kind).toLowerCase()}`,
        payload: { kind: ctx.focus.kind, id: ctx.focus.id },
      });
    } else if (ctx.routeCaseId && ctx.caseMaterial) {
      actions.push({
        id: newId(),
        kind: "navigate",
        label: `Open case ${ctx.caseMaterial.headline.replace(/\*\*/g, "")}`,
        payload: { href: `/workbench/cases?selected=${encodeURIComponent(ctx.routeCaseId)}` },
      });
    }
  }

  return actions.slice(0, 3);
}

export function navigationToolDetail(
  question: string,
  actions: AgentProposedAction[]
): string | undefined {
  if (actions.length === 0) return undefined;
  if (actions.every((a) => a.kind === "open_entity" || a.kind === "navigate")) {
    return actions.map((a) => a.detail ?? a.payload.href ?? a.label).join(" · ");
  }
  const interpretation = interpret(question);
  const rendered = renderQuery(interpretation.query);
  if (rendered) return rendered;
  return actions.map((a) => a.label).join(" · ");
}

export function isEntityNavigationPayload(
  payload: Record<string, string>
): payload is { kind: EntityKind; id: string } {
  return Boolean(payload.kind && payload.id && !payload.href);
}
