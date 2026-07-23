/**
 * Lookup-specific agent suggestion chips — research pivots from history and
 * the active session, not enterprise environmental queries.
 */

import {
  LOOKUP_CHAT_STARTER_PROMPTS,
  LOOKUP_RESEARCH_ASSIST,
} from "./lookup-agent-rubric";
import { formatRoundedScore } from "./reply-presentation";
import type { AgentContextSuggestion } from "./context-suggestions";
import { extractMessageFollowUpSuggestions } from "./message-follow-up-suggestions";
import type { AgentLookupResearchContext } from "./lookup-research-context";
import type { AgentPageContext } from "./types";
import { collectRelatedIndicators } from "@/lib/enrichment/related-indicators";
import { extractIndicatorAssociations } from "./research-tools/indicator-associations";

const MAX_LOOKUP_SUGGESTIONS = 6;
/** Predictive "next move" pivots derived from the current lookup's own evidence.
 *  Capped so at least a couple of generic actions still make the 6-chip budget. */
const MAX_PIVOT_SUGGESTIONS = 3;

function pushSuggestion(
  list: AgentContextSuggestion[],
  seen: Set<string>,
  suggestion: AgentContextSuggestion
): void {
  if (list.length >= MAX_LOOKUP_SUGGESTIONS || seen.has(suggestion.id)) return;
  seen.add(suggestion.id);
  list.push(suggestion);
}

function promptLabel(prompt: string): string {
  if (prompt.length <= 36) return prompt;
  return `${prompt.slice(0, 33)}…`;
}

/** Keep reopen/compare chip labels inside the bubble — hashes get a middle ellipsis. */
export function formatSuggestionIocValue(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length <= 28) return trimmed;
  if (/^[a-f0-9]{32,}$/i.test(trimmed)) {
    return `${trimmed.slice(0, 8)}…${trimmed.slice(-8)}`;
  }
  if (trimmed.length <= 36) return trimmed;
  return `${trimmed.slice(0, 33)}…`;
}

function reopenLabel(value: string): string {
  return `Reopen ${formatSuggestionIocValue(value)}`;
}

/**
 * Cursor-style "next move" chips — concrete pivots the analyst is most likely
 * to reach for next, derived from the active lookup's own enrichment rather than
 * generic actions. Named malware families and linked CVEs lead (strongest
 * attribution), then passive-DNS / co-resolution peers. Each chip is one click to
 * the next lookup: `tell me about <family> malware`, `what is <CVE>`, `look up <ioc>`.
 */
function pivotSuggestions(
  session: NonNullable<AgentLookupResearchContext["activeSession"]>,
  list: AgentContextSuggestion[],
  seen: Set<string>
): void {
  const enrichment = session.enrichment;
  if (!enrichment) return;

  const associations = extractIndicatorAssociations(enrichment);
  const peers = collectRelatedIndicators(enrichment);

  const candidates: AgentContextSuggestion[] = [
    ...associations.malwareFamilies.map((malware) => ({
      id: `pivot_malware_${malware.family.toLowerCase()}`,
      label: `Investigate ${malware.family}`,
      prompt: `tell me about ${malware.family} malware`,
    })),
    ...associations.cves.map((cve) => ({
      id: `pivot_cve_${cve.cveId.toLowerCase()}`,
      label: `Open ${cve.cveId}`,
      prompt: `what is ${cve.cveId}`,
    })),
    ...peers.map((peer) => ({
      id: `pivot_peer_${peer.type}_${peer.value.toLowerCase()}`,
      label: `Look up ${formatSuggestionIocValue(peer.value)}`,
      prompt: `look up ${peer.value}`,
    })),
  ];

  for (const candidate of candidates.slice(0, MAX_PIVOT_SUGGESTIONS)) {
    pushSuggestion(list, seen, candidate);
  }
}

function activeSessionSuggestions(
  session: NonNullable<AgentLookupResearchContext["activeSession"]>,
  research: AgentLookupResearchContext,
  list: AgentContextSuggestion[],
  seen: Set<string>
): void {
  const value = session.normalizedValue;

  pushSuggestion(list, seen, {
    id: "lookup_web_search",
    label: "Search advisories",
    prompt: `search the web for ${value} threat intel`,
  });

  pushSuggestion(list, seen, {
    id: "lookup_refresh",
    label: "Refresh enrichment",
    prompt: "refresh enrichment on this lookup",
  });

  pushSuggestion(list, seen, {
    id: "lookup_score",
    label: "Explain this score",
    prompt: "what does this score mean?",
  });

  if (!session.hasBrief) {
    pushSuggestion(list, seen, {
      id: "lookup_brief_hint",
      label: "Generate brief",
      prompt: "how do I get a brief for this lookup?",
    });
  }

  const peer = research.recentHistory.find(
    (row) => row.sessionId !== session.sessionId && row.normalizedValue !== value
  );
  if (peer && research.recentHistory.length >= 2) {
    pushSuggestion(list, seen, {
      id: `compare_${peer.sessionId}`,
      label: `Compare with ${formatSuggestionIocValue(peer.normalizedValue)}`,
      prompt: `compare ${value} and ${peer.normalizedValue}`,
    });
  }
}

function historySuggestions(
  research: AgentLookupResearchContext,
  list: AgentContextSuggestion[],
  seen: Set<string>
): void {
  const activeValue = research.activeSession?.normalizedValue;
  for (const row of research.recentHistory) {
    if (row.normalizedValue === activeValue) continue;
    pushSuggestion(list, seen, {
      id: `reopen_${row.sessionId}`,
      label: reopenLabel(row.normalizedValue),
      prompt: `reopen ${row.normalizedValue}`,
    });
    if (list.length >= MAX_LOOKUP_SUGGESTIONS) break;
  }
}

function compareSuggestions(
  compare: NonNullable<AgentLookupResearchContext["compare"]>,
  list: AgentContextSuggestion[],
  seen: Set<string>
): void {
  pushSuggestion(list, seen, {
    id: "compare_left",
    label: reopenLabel(compare.left),
    prompt: `reopen ${compare.left}`,
  });
  pushSuggestion(list, seen, {
    id: "compare_right",
    label: reopenLabel(compare.right),
    prompt: `reopen ${compare.right}`,
  });
}

function bulkSuggestions(
  bulkValues: string[],
  list: AgentContextSuggestion[],
  seen: Set<string>
): void {
  const first = bulkValues[0];
  const second = bulkValues[1];
  if (first) {
    pushSuggestion(list, seen, {
      id: "bulk_open_first",
      label: reopenLabel(first),
      prompt: `reopen ${first}`,
    });
  }
  if (first && second) {
    pushSuggestion(list, seen, {
      id: "bulk_compare",
      label: `Compare ${formatSuggestionIocValue(first)} vs ${formatSuggestionIocValue(second)}`,
      prompt: `compare ${first} and ${second}`,
    });
  }
}

function padLookupStarters(list: AgentContextSuggestion[], seen: Set<string>): AgentContextSuggestion[] {
  for (const prompt of LOOKUP_CHAT_STARTER_PROMPTS) {
    if (list.length >= MAX_LOOKUP_SUGGESTIONS) break;
    pushSuggestion(list, seen, {
      id: `lookup_starter_${prompt}`,
      label: promptLabel(prompt),
      prompt,
    });
  }
  return list;
}

export function buildLookupAgentSuggestions(input: {
  context: AgentPageContext;
  research: AgentLookupResearchContext | null;
  lastAssistantMessage?: string | null;
}): AgentContextSuggestion[] {
  const followUps = input.lastAssistantMessage
    ? extractMessageFollowUpSuggestions(input.lastAssistantMessage)
    : [];
  if (followUps.length > 0) {
    return followUps.slice(0, MAX_LOOKUP_SUGGESTIONS);
  }

  const list: AgentContextSuggestion[] = [];
  const seen = new Set<string>();
  const research = input.research;

  if (!research) {
    return LOOKUP_CHAT_STARTER_PROMPTS.map((prompt, index) => ({
      id: `lookup_starter_${index}`,
      label: promptLabel(prompt),
      prompt,
    }));
  }

  if (research.activeSession) {
    pivotSuggestions(research.activeSession, list, seen);
    activeSessionSuggestions(research.activeSession, research, list, seen);
  } else if (research.compare) {
    compareSuggestions(research.compare, list, seen);
  } else if (research.activeTabKind === "bulk" && research.bulkValues.length > 0) {
    bulkSuggestions(research.bulkValues, list, seen);
  }

  if (list.length < MAX_LOOKUP_SUGGESTIONS) {
    historySuggestions(research, list, seen);
  }

  if (list.length === 0) {
    return padLookupStarters([], seen).slice(0, MAX_LOOKUP_SUGGESTIONS);
  }

  return padLookupStarters(list, seen).slice(0, MAX_LOOKUP_SUGGESTIONS);
}

export function lookupSuggestionHeadline(
  context: AgentPageContext,
  research: AgentLookupResearchContext | null
): string {
  if (research?.activeSession) {
    const session = research.activeSession;
    const score =
      session.score !== undefined ? ` · score ${formatRoundedScore(session.score)}` : "";
    return `Researching ${session.normalizedValue}${score}`;
  }

  if (research?.compare) {
    return `Comparing ${research.compare.left} and ${research.compare.right}`;
  }

  if (research?.activeTabKind === "bulk") {
    return `Bulk lookup · ${research.bulkValues.length} IOC${research.bulkValues.length === 1 ? "" : "s"}`;
  }

  if (research && research.recentHistory.length > 0) {
    return `Lookup · ${research.recentHistory.length} IOC${research.recentHistory.length === 1 ? "" : "s"} in your history`;
  }

  return `You're on ${context.locationLabel} — look up an IOC to start researching.`;
}

/** Chip section label for Lookup vs enterprise. */
export function lookupSuggestionSectionLabel(): string {
  return "Continue your research";
}

export { LOOKUP_RESEARCH_ASSIST };
