import type { AgentPageContext, AgentProposedAction } from "@/lib/agent/types";
import { resolveCaseTemplateFromText } from "@/lib/agent/case-workflow";
import { resolveIndicatorFromText } from "@/lib/agent/navigation";
import type { Indicator, IndicatorType } from "@/lib/types";

const IP_RE = /\b(?:\d{1,3}\.){3}\d{1,3}\b/;
const HASH_RE = /\b[a-fA-F0-9]{32,64}\b/;
const DOMAIN_RE = /\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}\b/i;

function newId(): string {
  return `act_${Math.random().toString(36).slice(2, 10)}`;
}

function focusedIndicatorId(ctx: AgentPageContext, question: string): string | null {
  if (ctx.focus?.kind === "indicator") return ctx.focus.id;
  if (ctx.routeIndicatorId) return ctx.routeIndicatorId;
  const caseIds = ctx.caseIndicatorIds;
  if (!caseIds?.length) return null;
  if (caseIds.length === 1) return caseIds[0];
  if (/\b(this|current)\s+(indicator|ioc)\b/i.test(question)) return caseIds[0];
  return null;
}

function resolveTargetIndicator(
  question: string,
  ctx: AgentPageContext,
  indicators: Array<Pick<Indicator, "id" | "type" | "value">>
): Pick<Indicator, "id" | "type" | "value"> | null {
  return (
    resolveIndicatorFromText(question, indicators) ??
    (() => {
      const id = focusedIndicatorId(ctx, question);
      if (!id) return null;
      return indicators.find((i) => i.id === id) ?? null;
    })()
  );
}

function wantsSubmit(question: string): boolean {
  const lower = question.toLowerCase();
  if (/\b(submit|ingest|add|import|upload)\b/.test(lower) && /\b(indicator|ioc|observable)\b/.test(lower)) {
    return true;
  }
  return (
    /\b(submit|ingest)\b/i.test(question) &&
    (IP_RE.test(question) || HASH_RE.test(question) || DOMAIN_RE.test(question))
  );
}

function wantsEnrich(question: string): boolean {
  return /\b(enrich|enrichment|re-enrich|refresh enrichment|run enrichment|vendor data)\b/i.test(
    question
  );
}

function wantsReport(question: string): boolean {
  return /\b(report|export pdf|generate report|pull a report|build a report)\b/i.test(question);
}

function submitHref(type: IndicatorType, value: string): string {
  const sp = new URLSearchParams();
  sp.set("type", type);
  sp.set("value", value);
  return `/profile/submit-indicator?${sp.toString()}`;
}

function detectSubmitIoc(
  question: string,
  indicators: Array<Pick<Indicator, "id" | "type" | "value">>
): { type: IndicatorType; value: string } | null {
  const existing = resolveIndicatorFromText(question, indicators);
  if (existing) return { type: existing.type, value: existing.value };

  const ip = question.match(IP_RE);
  if (ip) return { type: "ip", value: ip[0] };

  const hash = question.match(HASH_RE);
  if (hash) {
    return {
      type: hash[0].length === 64 ? "hash_sha256" : "hash_md5",
      value: hash[0],
    };
  }

  const domain = question.match(DOMAIN_RE);
  if (domain) return { type: "domain", value: domain[0] };

  return null;
}

/**
 * Agent-mode workflows beyond navigation and search.
 */
export function parseWorkflowIntent(
  question: string,
  ctx: AgentPageContext,
  indicators: Array<Pick<Indicator, "id" | "type" | "value">>
): AgentProposedAction[] {
  const lower = question.toLowerCase();
  const actions: AgentProposedAction[] = [];

  const templateKind = resolveCaseTemplateFromText(question);
  if (templateKind) {
    const indicator = resolveTargetIndicator(question, ctx, indicators);
    actions.push({
      id: newId(),
      kind: "create_case",
      label: `Create ${templateKind.replace(/_/g, " ")} case`,
      detail: indicator ? `Attach ${indicator.value}` : undefined,
      payload: {
        templateKind,
        ...(indicator ? { indicatorId: indicator.id } : {}),
      },
    });
    return actions;
  }

  if (wantsSubmit(question)) {
    const ioc = detectSubmitIoc(question, indicators);
    if (ioc) {
      actions.push({
        id: newId(),
        kind: "submit_indicator",
        label: `Submit ${ioc.value}`,
        detail: `${ioc.type} · opens validation & enrichment`,
        payload: { type: ioc.type, value: ioc.value },
      });
      return actions;
    }
    actions.push({
      id: newId(),
      kind: "navigate",
      label: "Open indicator submission",
      payload: { href: "/profile/submit-indicator" },
    });
    return actions;
  }

  if (wantsEnrich(question)) {
    const indicator = resolveTargetIndicator(question, ctx, indicators);
    if (indicator) {
      actions.push({
        id: newId(),
        kind: "enrich_indicator",
        label: `Enrich ${indicator.value}`,
        detail: `${indicator.type} · vendor APIs`,
        payload: { indicatorId: indicator.id },
      });
      return actions;
    }
  }

  if (wantsReport(question)) {
    const indicator = resolveTargetIndicator(question, ctx, indicators);
    if (indicator) {
      actions.push({
        id: newId(),
        kind: "generate_report",
        label: `Generate report for ${indicator.value}`,
        detail: `${indicator.type} · ${indicator.id}`,
        payload: { indicatorId: indicator.id },
      });
      return actions;
    }
  }

  if (ctx.focus?.kind === "indicator" && (lower.includes("report") || lower.includes("export"))) {
    actions.push({
      id: newId(),
      kind: "generate_report",
      label: "Generate indicator report",
      detail: ctx.focus.id,
      payload: { indicatorId: ctx.focus.id },
    });
  }

  return actions.slice(0, 3);
}
