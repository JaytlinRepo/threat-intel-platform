import type { AgentLookupResearchContext, AgentLookupHistoryRow } from "./lookup-research-context";
import { resolveLookupValueFromText } from "./lookup-research-context";
import type { AgentProposedAction } from "./types";
import { refangIndicatorValue, normalizeIndicatorValue } from "@/lib/indicator-normalize";

// Octet-validated IPv4 — rejects out-of-range junk like 999.999.999.999 so the
// agent never proposes an enrichment lookup on a value that can't be an IP.
const OCTET = "(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)";
const IP_RE = new RegExp(`\\b(?:${OCTET}\\.){3}${OCTET}\\b`);
const HASH_RE = /\b[a-fA-F0-9]{32,64}\b/;
const DOMAIN_RE = /\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}\b/i;

const IP_G = new RegExp(`\\b(?:${OCTET}\\.){3}${OCTET}\\b`, "g");
const HASH_G = /\b[a-fA-F0-9]{32,64}\b/g;
const DOMAIN_G = /\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}\b/gi;

function newId(): string {
  return `act_${Math.random().toString(36).slice(2, 10)}`;
}

/** True when the analyst wants several IOCs handled together as a collection. */
function wantsBulkCollection(question: string): boolean {
  return /\b(bulk|collection|batch|group (them|these)|these together|all of these|all at once|look (them|these) up|add (them|these))\b/i.test(
    question
  );
}

/** Pull every distinct IOC out of a question, in the order the user typed them. */
function extractAllLookupValues(question: string): string[] {
  const refanged = refangIndicatorValue(question);
  const hits: Array<{ index: number; value: string }> = [];
  for (const m of refanged.matchAll(IP_G)) {
    hits.push({ index: m.index ?? 0, value: normalizeIndicatorValue("ip", m[0]) });
  }
  for (const m of refanged.matchAll(HASH_G)) {
    hits.push({ index: m.index ?? 0, value: m[0].toLowerCase() });
  }
  for (const m of refanged.matchAll(DOMAIN_G)) {
    hits.push({ index: m.index ?? 0, value: normalizeIndicatorValue("domain", m[0]) });
  }
  hits.sort((a, b) => a.index - b.index);

  const seen = new Set<string>();
  const found: string[] = [];
  for (const hit of hits) {
    const key = hit.value.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      found.push(hit.value);
    }
  }
  return found;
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

  // Bulk collection: several IOCs to look up together. A list of 3+ IOCs is
  // treated as a collection outright; 2 need an explicit "bulk/collection" cue
  // so relational questions ("is A related to B?") aren't hijacked.
  const allIocs = extractAllLookupValues(question);
  if (allIocs.length >= 3 || (allIocs.length >= 2 && wantsBulkCollection(question))) {
    return [
      {
        id: newId(),
        kind: "lookup_open_session",
        label: `Create a collection from ${allIocs.length} indicators`,
        detail: "Runs a bulk lookup and saves the set under Collections (Pro/Max plans)",
        payload: { value: allIocs.join(", ") },
      },
    ];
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
