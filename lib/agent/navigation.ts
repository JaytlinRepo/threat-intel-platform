import type { EntityKind } from "@/lib/entity-overlay-paths";
import { entityLabel } from "@/lib/agent/context";
import {
  detectWorkbenchTab,
  hasNavigationIntent,
  resolveAppNavigation,
  shouldUseWorkbenchSearch,
} from "@/lib/agent/app-routes";
import type { AgentPageContext, AgentProposedAction } from "@/lib/agent/types";
import {
  indicatorLookupKey,
  normalizeIndicatorValue,
  refangIndicatorValue,
} from "@/lib/indicator-normalize";
import {
  interpret,
  renderQuery,
} from "@/lib/search-query";
import type { Indicator, IndicatorType } from "@/lib/types";
import {
  indicatorTabLabel,
  type IndicatorTab,
} from "@/lib/indicator-detail-tabs";

const INDICATOR_ID_RE = /\bind_[a-z0-9_]+\b/i;
const IP_RE = /\b(?:\d{1,3}\.){3}\d{1,3}\b/;
const HASH_RE = /\b[a-fA-F0-9]{32,64}\b/;
const DOMAIN_RE = /\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}\b/i;

function newId(): string {
  return `act_${Math.random().toString(36).slice(2, 10)}`;
}

export { detectWorkbenchTab, hasNavigationIntent, shouldUseWorkbenchSearch, resolveAppNavigation } from "@/lib/agent/app-routes";

export function resolveIndicatorFromText(
  text: string,
  indicators: Array<Pick<Indicator, "id" | "type" | "value">>
): Pick<Indicator, "id" | "type" | "value"> | null {
  const idMatch = text.match(INDICATOR_ID_RE);
  if (idMatch) {
    const id = idMatch[0];
    const byId = indicators.find((i) => i.id.toLowerCase() === id.toLowerCase());
    if (byId) return byId;
  }

  const refanged = refangIndicatorValue(text);

  const ipMatch = refanged.match(IP_RE);
  if (ipMatch) {
    const ip = normalizeIndicatorValue("ip", ipMatch[0]);
    const found = indicators.find(
      (i) => i.type === "ip" && indicatorLookupKey(i.type, i.value) === indicatorLookupKey("ip", ip)
    );
    if (found) return found;
  }

  const hashMatch = refanged.match(HASH_RE);
  if (hashMatch) {
    const hash = hashMatch[0].toLowerCase();
    const type: IndicatorType = hash.length === 64 ? "hash_sha256" : "hash_md5";
    const found = indicators.find(
      (i) =>
        (i.type === "hash_sha256" || i.type === "hash_md5") &&
        normalizeIndicatorValue(i.type, i.value).toLowerCase() === hash
    );
    if (found) return found;
    const anyHash = indicators.find((i) =>
      normalizeIndicatorValue(i.type, i.value).toLowerCase().includes(hash)
    );
    if (anyHash) return anyHash;
  }

  const domainMatch = refanged.match(DOMAIN_RE);
  if (domainMatch) {
    const domain = normalizeIndicatorValue("domain", domainMatch[0]);
    const found = indicators.find(
      (i) =>
        i.type === "domain" &&
        indicatorLookupKey(i.type, i.value) === indicatorLookupKey("domain", domain)
    );
    if (found) return found;
  }

  for (const indicator of indicators) {
    const normalized = normalizeIndicatorValue(indicator.type, indicator.value);
    if (normalized.length < 4) continue;
    if (refanged.toLowerCase().includes(normalized.toLowerCase())) {
      return indicator;
    }
  }

  return null;
}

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
  if (/\breports?\b/.test(lower)) return "reports";
  if (/\b(intel|intelligence)\b/.test(lower)) return "intelligence";
  if (/\b(activity|audit trail)\b/.test(lower)) return "activity";
  if (/\bassociations?\b/.test(lower)) return "associations";
  if (/\bsplunk\b/.test(lower)) return "splunk";
  if (/\b(summary|overview)\b/.test(lower)) return "overview";
  return null;
}

function wantsIndicatorOpen(question: string, indicator: Pick<Indicator, "value">): boolean {
  const lower = question.toLowerCase();
  return (
    IP_RE.test(question) ||
    HASH_RE.test(question) ||
    INDICATOR_ID_RE.test(question) ||
    DOMAIN_RE.test(question) ||
    /\b(open|show|view|pull up|bring up|see|look at|go to)\b/i.test(question) ||
    lower.includes(indicator.value.toLowerCase())
  );
}

function referencesFocusedIndicator(question: string): boolean {
  return (
    /\b(this|that|the|current)\s+(indicator|ioc)\b/i.test(question) ||
    /\bopen\s+(it|this|that)\b/i.test(question)
  );
}

function resolveFocusedIndicator(
  question: string,
  ctx: AgentPageContext,
  indicators: Array<Pick<Indicator, "id" | "type" | "value">>
): Pick<Indicator, "id" | "type" | "value"> | null {
  if (!referencesFocusedIndicator(question)) return null;
  const id =
    ctx.focus?.kind === "indicator"
      ? ctx.focus.id
      : ctx.routeIndicatorId ?? null;
  if (!id) return null;
  return indicators.find((i) => i.id === id) ?? null;
}

export function parseNavigationIntent(
  question: string,
  ctx: AgentPageContext,
  indicators: Array<Pick<Indicator, "id" | "type" | "value">>
): AgentProposedAction[] {
  const actions: AgentProposedAction[] = [];

  const indicator =
    resolveIndicatorFromText(question, indicators) ??
    resolveFocusedIndicator(question, ctx, indicators);
  const indicatorTab = detectIndicatorTab(question);

  if (indicator && (wantsIndicatorOpen(question, indicator) || indicatorTab)) {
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
        payload: { href: `/workbench/cases/${ctx.routeCaseId}` },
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
