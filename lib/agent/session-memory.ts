import { resolveFocusMaterial } from "./context-material";
import type { AgentContextMaterial } from "./context-material";
import { resolveIndicatorFromText } from "./indicator-resolve";
import type { AgentMessage, AgentPageContext } from "./types";
import type { Indicator } from "@/lib/types";

const CVE_ID_RE = /\bCVE-\d{4}-\d+\b/i;
const CASE_ID_RE = /\bcase_[a-z0-9_]+\b/i;

export interface AgentThreadFocus {
  indicatorId?: string;
  vulnerabilityId?: string;
  caseId?: string;
  cveId?: string;
}

/** User is referring to a subject already in the conversation without naming it. */
export function referencesDeicticIndicator(question: string): boolean {
  const lower = question.toLowerCase();
  return (
    /\b(this|that|the|current)\s+(indicator|ioc)\b/i.test(question) ||
    /\b(open|show|view|pull|bring)\s+(it|this|that)\b/i.test(question) ||
    /\bpull\s+it\s+up\b/i.test(lower) ||
    /\b(that one|the same one)\b/i.test(lower) ||
    /\b(for|about|on)\s+it\b/i.test(lower)
  );
}

/**
 * Follow-up wants analysis of the focused indicator — not another open/navigate.
 * Shared by enterprise routing; Lookup session scope has its own inquiry detectors.
 */
export function isIndicatorAnalysisFollowUp(question: string): boolean {
  const lower = question.toLowerCase().trim();
  return (
    /\b(tell me (more )?(about|of)|what about|describe|explain|summarize|overview)\b/i.test(
      lower
    ) ||
    /\b(how bad|how risky|what supports|why (is|was)|what (is|does) (it|this))\b/i.test(lower) ||
    /^(about|regarding)\s+it\??$/i.test(lower)
  );
}

/** Follow-up is about an indicator even when the user omits "it" / "this indicator". */
export function isIndicatorScopedQuestion(question: string): boolean {
  const lower = question.toLowerCase();
  if (referencesDeicticIndicator(question)) return true;
  if (isIndicatorAnalysisFollowUp(question)) return true;
  return (
    /\b(score|verdict|relevance|evidence|enrich(?:ment)?|report|cve|vulnerability|kev|tags|associations|activity|priority|triage)\b/i.test(
      lower
    ) ||
    /\b(tell me more|what about|how bad|how risky|what supports)\b/i.test(lower) ||
    /\b(pull (it )?up|show (me )?(it|that)|open (it|that))\b/i.test(lower)
  );
}

function indicatorFromActionPayload(
  payload: Record<string, string>
): string | undefined {
  if (payload.indicatorId) return payload.indicatorId;
  if (payload.kind === "indicator" && payload.id) return payload.id;
  return undefined;
}

/**
 * Walk the thread (oldest → newest) and keep the latest mentioned entity ids.
 */
export function buildThreadFocus(
  messages: AgentMessage[],
  indicators: Array<Pick<Indicator, "id" | "type" | "value">>,
  material?: AgentContextMaterial
): AgentThreadFocus {
  const focus: AgentThreadFocus = {};

  for (const message of messages) {
    const text = message.content?.trim();
    if (text) {
      const indicator = resolveIndicatorFromText(text, indicators);
      if (indicator) focus.indicatorId = indicator.id;

      const cveMatch = text.match(CVE_ID_RE);
      if (cveMatch) {
        focus.cveId = cveMatch[0].toUpperCase();
        const vuln = material?.vulnerabilities.find(
          (v) => v.cveId.toUpperCase() === focus.cveId
        );
        if (vuln) focus.vulnerabilityId = vuln.id;
      }

      const caseMatch = text.match(CASE_ID_RE);
      if (caseMatch) focus.caseId = caseMatch[0];
    }

    for (const action of message.proposedActions ?? []) {
      const indicatorId = indicatorFromActionPayload(action.payload);
      if (indicatorId) focus.indicatorId = indicatorId;
    }
  }

  return focus;
}

export function resolveSessionIndicator(
  question: string,
  ctx: AgentPageContext,
  indicators: Array<Pick<Indicator, "id" | "type" | "value">>,
  threadFocus: AgentThreadFocus
): Pick<Indicator, "id" | "type" | "value"> | null {
  const explicit = resolveIndicatorFromText(question, indicators);
  if (explicit) return explicit;

  const deictic = referencesDeicticIndicator(question);
  const scoped = isIndicatorScopedQuestion(question);

  if ((deictic || scoped) && threadFocus.indicatorId) {
    const fromThread = indicators.find((i) => i.id === threadFocus.indicatorId);
    if (fromThread) return fromThread;
  }

  const pageId =
    ctx.focus?.kind === "indicator" ? ctx.focus.id : ctx.routeIndicatorId ?? null;
  if (pageId) {
    const fromPage = indicators.find((i) => i.id === pageId);
    if (fromPage) return fromPage;
  }

  if (scoped && threadFocus.indicatorId) {
    return indicators.find((i) => i.id === threadFocus.indicatorId) ?? null;
  }

  const caseIndicatorIds = ctx.caseIndicatorIds;
  if (deictic && caseIndicatorIds?.length === 1) {
    return indicators.find((i) => i.id === caseIndicatorIds[0]) ?? null;
  }

  return null;
}

/** Apply thread focus to page context when the UI has no indicator in view. */
export function augmentContextWithThreadFocus(
  ctx: AgentPageContext,
  question: string,
  threadFocus: AgentThreadFocus,
  material?: AgentContextMaterial
): AgentPageContext {
  const hasPageIndicatorFocus = Boolean(
    ctx.focus?.kind === "indicator" || ctx.routeIndicatorId
  );
  if (hasPageIndicatorFocus || !threadFocus.indicatorId || !material) return ctx;
  if (!isIndicatorScopedQuestion(question)) return ctx;

  const focusEntity = { kind: "indicator" as const, id: threadFocus.indicatorId };
  return {
    ...ctx,
    focus: focusEntity,
    focusMaterial: resolveFocusMaterial(focusEntity, material),
  };
}
