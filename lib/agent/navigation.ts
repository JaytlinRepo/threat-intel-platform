import type { EntityKind } from "@/lib/entity-overlay-paths";
import { entityLabel } from "@/lib/agent/context";
import type { AgentPageContext, AgentProposedAction } from "@/lib/agent/types";
import {
  indicatorLookupKey,
  normalizeIndicatorValue,
  refangIndicatorValue,
} from "@/lib/indicator-normalize";
import {
  interpret,
  isEmptyStructuredQuery,
  renderQuery,
} from "@/lib/search-query";
import type { Indicator, IndicatorType } from "@/lib/types";

const NAV_VERB_RE =
  /\b(show|see|view|open|pull up|bring up|go to|navigate|take me to|list|find|search|look at|display)\b/i;

const INDICATOR_ID_RE = /\bind_[a-z0-9_]+\b/i;
const IP_RE = /\b(?:\d{1,3}\.){3}\d{1,3}\b/;
const HASH_RE = /\b[a-fA-F0-9]{32,64}\b/;
const DOMAIN_RE = /\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}\b/i;

function newId(): string {
  return `act_${Math.random().toString(36).slice(2, 10)}`;
}

function hasNavigationIntent(question: string): boolean {
  const lower = question.toLowerCase();
  return (
    NAV_VERB_RE.test(question) ||
    /\blast \d+ days?\b/.test(lower) ||
    /\b(last|past|this) week\b/.test(lower) ||
    /\btoday\b/.test(lower) ||
    /\brecent(ly)?\b/.test(lower)
  );
}

function detectWorkbenchTab(question: string): string {
  const lower = question.toLowerCase();
  if (/\bcases?\b/.test(lower)) return "/workbench/cases";
  if (/\bcampaigns?\b/.test(lower)) return "/workbench/campaigns";
  if (/\b(watchlists?|watch lists?)\b/.test(lower)) return "/workbench/watchlists";
  if (/\b(events?|platform events?)\b/.test(lower)) return "/workbench/events";
  if (/\b(groups?|clusters?)\b/.test(lower)) return "/workbench/groups";
  return "/workbench/indicators";
}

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
  if (!rendered && !/\bindicators?\b/i.test(question)) {
    return null;
  }

  const tab = detectWorkbenchTab(question);
  const query = rendered || question.trim();
  const tabLabel = tab.split("/").pop() ?? "indicators";

  return {
    id: newId(),
    kind: "run_search",
    label: rendered
      ? `Run workbench search on ${tabLabel}`
      : `Open ${tabLabel} with query`,
    detail: query,
    payload: { query, tab },
  };
}

export function parseNavigationIntent(
  question: string,
  ctx: AgentPageContext,
  indicators: Array<Pick<Indicator, "id" | "type" | "value">>
): AgentProposedAction[] {
  const lower = question.toLowerCase();
  const actions: AgentProposedAction[] = [];

  const indicator = resolveIndicatorFromText(question, indicators);
  const explicitEntityOpen =
    indicator &&
    (IP_RE.test(question) ||
      HASH_RE.test(question) ||
      INDICATOR_ID_RE.test(question) ||
      (/\b(open|show|view|pull up|bring up|see|look at)\b/i.test(question) &&
        (lower.includes("indicator") ||
          lower.includes("ioc") ||
          question.toLowerCase().includes(indicator.value.toLowerCase()))));

  if (explicitEntityOpen && indicator) {
    actions.push({
      id: newId(),
      kind: "open_entity",
      label: `Open indicator ${indicator.value}`,
      detail: `${indicator.type} · ${indicator.id}`,
      payload: { kind: "indicator", id: indicator.id },
    });
    return actions;
  }

  if (/\b(dashboard|dashboards|home)\b/i.test(question) && hasNavigationIntent(question)) {
    return [
      {
        id: newId(),
        kind: "navigate",
        label: "Go to dashboards",
        payload: { href: "/dashboards" },
      },
    ];
  }

  if (
    /\b(threat actor|threat group|threat groups|intelligence)\b/i.test(question) &&
    hasNavigationIntent(question) &&
    !/\bindicators?\b/i.test(question)
  ) {
    return [
      {
        id: newId(),
        kind: "navigate",
        label: "Go to threat actors",
        payload: { href: "/intelligence/threat-groups" },
      },
    ];
  }

  if (/\bworkbench\b/i.test(question) && hasNavigationIntent(question)) {
    const tab = detectWorkbenchTab(question);
    return [
      {
        id: newId(),
        kind: "navigate",
        label: `Go to ${tab.split("/").pop()}`,
        payload: { href: tab },
      },
    ];
  }

  if (hasNavigationIntent(question)) {
    const searchAction = searchNavigationAction(question);
    if (searchAction) {
      const interpretation = interpret(question);
      if (!isEmptyStructuredQuery(interpretation.query) || /\b(all )?indicators?\b/i.test(question)) {
        actions.push(searchAction);
      }
    }
  }

  if (actions.length === 0 && ctx.focus && hasNavigationIntent(question)) {
    actions.push({
      id: newId(),
      kind: "navigate",
      label: `Open full view for ${entityLabel(ctx.focus.kind).toLowerCase()}`,
      payload: { kind: ctx.focus.kind, id: ctx.focus.id },
    });
  }

  return actions.slice(0, 3);
}

export function navigationToolDetail(
  question: string,
  actions: AgentProposedAction[]
): string | undefined {
  if (actions.length === 0) return undefined;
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
