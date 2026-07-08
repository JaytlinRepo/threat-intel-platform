import type { AgentLookupResearchContext, AgentLookupHistoryRow } from "./lookup-research-context";
import { resolveLookupValueFromText } from "./lookup-research-context";
import type { AgentProposedAction } from "./types";
import { refangIndicatorValue, normalizeIndicatorValue } from "@/lib/indicator-normalize";

const IP_RE = /\b(?:\d{1,3}\.){3}\d{1,3}\b/;
const HASH_RE = /\b[a-fA-F0-9]{32,64}\b/;
const DOMAIN_RE = /\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}\b/i;

function newId(): string {
  return `act_${Math.random().toString(36).slice(2, 10)}`;
}

function wantsRefresh(question: string): boolean {
  return /\b(refresh|re-?query|update)\b.*\b(enrich|enrichment|sources?|vendors?)\b/i.test(question);
}

function wantsReopen(question: string): boolean {
  return /\b(reopen|open again|pull up again|show again)\b/i.test(question);
}

function wantsCompare(question: string): boolean {
  return /\bcompare\b/i.test(question);
}

function wantsLookupRun(question: string): boolean {
  return /\b(lookup|research|investigate)\b/i.test(question);
}

function parseComparePair(
  question: string,
  research: AgentLookupResearchContext
): { left: string; right: string } | null {
  const explicit = question.match(
    /\bcompare\s+([^\s,]+)\s+(?:and|vs\.?|versus|with)\s+([^\s,?]+)/i
  );
  if (explicit) {
    return { left: explicit[1]!, right: explicit[2]! };
  }

  if (research.compare) {
    return research.compare;
  }

  return null;
}

function extractLookupValueFromQuestion(question: string): string | null {
  const refanged = refangIndicatorValue(question);
  const ipMatch = refanged.match(IP_RE);
  if (ipMatch) return normalizeIndicatorValue("ip", ipMatch[0]);

  const hashMatch = refanged.match(HASH_RE);
  if (hashMatch) return hashMatch[0].toLowerCase();

  const domainMatch = refanged.match(DOMAIN_RE);
  if (domainMatch) return normalizeIndicatorValue("domain", domainMatch[0]);

  return null;
}

function hasLookupIocMention(question: string): boolean {
  return (
    IP_RE.test(question) || HASH_RE.test(question) || DOMAIN_RE.test(question)
  );
}

function historyRowForValue(
  raw: string,
  research: AgentLookupResearchContext
): AgentLookupHistoryRow | null {
  const needle = raw.toLowerCase().replace(/^[\s"']+|[\s"']+$/g, "");
  return (
    research.recentHistory.find(
      (row) =>
        row.normalizedValue.toLowerCase() === needle ||
        row.value.toLowerCase() === needle ||
        row.normalizedValue.toLowerCase().includes(needle)
    ) ?? null
  );
}

export function parseLookupWorkflowIntent(
  question: string,
  research: AgentLookupResearchContext | null | undefined
): AgentProposedAction[] {
  if (!research) return [];

  if (wantsRefresh(question) && research.activeSession) {
    return [
      {
        id: newId(),
        kind: "lookup_refresh",
        label: `Refresh ${research.activeSession.normalizedValue}`,
        detail: "Re-query vendor sources for this lookup session",
        payload: { sessionId: research.activeSession.sessionId },
      },
    ];
  }

  if (wantsCompare(question)) {
    const pair = parseComparePair(question, research);
    if (pair) {
      const left = historyRowForValue(pair.left, research);
      const right = historyRowForValue(pair.right, research);
      if (left && right) {
        return [
          {
            id: newId(),
            kind: "lookup_compare",
            label: `Compare ${left.normalizedValue} vs ${right.normalizedValue}`,
            payload: { left: left.normalizedValue, right: right.normalizedValue },
          },
        ];
      }
      return [];
    }
  }

  if (
    wantsReopen(question) ||
    wantsLookupRun(question) ||
    hasLookupIocMention(question)
  ) {
    const resolved = resolveLookupValueFromText(question, research);
    if (resolved) {
      return [
        lookupOpenSessionAction(`Reopen ${resolved.normalizedValue}`, {
          sessionId: resolved.sessionId,
          value: resolved.normalizedValue,
        }, `${resolved.indicatorType} lookup session`),
      ];
    }

    const extracted = extractLookupValueFromQuestion(question);
    if (extracted && (wantsLookupRun(question) || wantsReopen(question) || hasLookupIocMention(question))) {
      return [
        lookupOpenSessionAction(`Look up ${extracted}`, {
          value: extracted,
        }, "Start a new lookup session"),
      ];
    }
  }

  return [];
}

function lookupOpenSessionAction(
  label: string,
  payload: Record<string, string>,
  detail?: string
): AgentProposedAction {
  return {
    id: newId(),
    kind: "lookup_open_session",
    label,
    ...(detail ? { detail } : {}),
    payload,
  };
}
