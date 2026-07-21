/**
 * Context-aware chat suggestions — clickable prompts tied to what the analyst
 * is viewing and tenant data already loaded (no invented relationships).
 */

import { AGENT_CHAT_STARTER_PROMPTS } from "./ability-rubric";
import { buildLookupAgentSuggestions, lookupSuggestionHeadline } from "./lookup-suggestions";
import { extractMessageFollowUpSuggestions } from "./message-follow-up-suggestions";
import { contextGrounding } from "./context";
import type { AgentLookupResearchContext } from "./lookup-research-context";
import type { AgentContextMaterial } from "./context-material";
import type { AgentPageContext } from "./types";
import type { Indicator, ThreatGroup } from "@/lib/types";

export type AgentContextSuggestion = {
  id: string;
  label: string;
  prompt: string;
};

const MAX_SUGGESTIONS = 6;

type IndicatorSlice = Pick<
  Indicator,
  "id" | "type" | "value" | "state" | "activityClass" | "tags" | "threatGroupIds" | "campaignIds"
>;

function pushSuggestion(
  list: AgentContextSuggestion[],
  seen: Set<string>,
  suggestion: AgentContextSuggestion
): void {
  if (list.length >= MAX_SUGGESTIONS || seen.has(suggestion.id)) return;
  seen.add(suggestion.id);
  list.push(suggestion);
}

function findIndicator(
  id: string | undefined,
  indicators: IndicatorSlice[]
): IndicatorSlice | undefined {
  if (!id) return undefined;
  return indicators.find((indicator) => indicator.id === id);
}

function threatGroupName(
  id: string,
  threatGroups: Array<Pick<ThreatGroup, "id" | "canonicalName">>
): string | undefined {
  return threatGroups.find((group) => group.id === id)?.canonicalName;
}

function indicatorSuggestions(input: {
  indicator: IndicatorSlice;
  context: AgentPageContext;
  material: AgentContextMaterial;
  indicators: IndicatorSlice[];
  threatGroups: Array<Pick<ThreatGroup, "id" | "canonicalName">>;
  list: AgentContextSuggestion[];
  seen: Set<string>;
}): void {
  const { indicator, context, material, indicators, threatGroups, list, seen } = input;
  const value = indicator.value;

  pushSuggestion(list, seen, {
    id: "enrich",
    label: "Refresh enrichment",
    prompt: `enrich ${value}`,
  });

  pushSuggestion(list, seen, {
    id: "report",
    label: "Generate report",
    prompt: `generate a report for ${value}`,
  });

  const attributedGroupId = indicator.threatGroupIds[0];
  if (attributedGroupId) {
    const name = threatGroupName(attributedGroupId, threatGroups);
    if (name) {
      pushSuggestion(list, seen, {
        id: `tg_search_${attributedGroupId}`,
        label: `${name} indicators`,
        prompt: `${name} indicators`,
      });
    }

    const peer = indicators.find(
      (entry) =>
        entry.id !== indicator.id &&
        entry.threatGroupIds.some((groupId) => indicator.threatGroupIds.includes(groupId))
    );
    if (peer) {
      pushSuggestion(list, seen, {
        id: `peer_${peer.id}`,
        label: `Open related ${peer.value}`,
        prompt: `open ${peer.value}`,
      });
    }
  }

  const linkedCase = material.cases.find((record) => record.indicatorIds.includes(indicator.id));
  if (linkedCase) {
    pushSuggestion(list, seen, {
      id: `case_${linkedCase.id}`,
      label: `Case: ${linkedCase.title}`,
      prompt: `open case ${linkedCase.title}`,
    });
  }

  const cveLink = material.indicatorCveLinks.find((link) => link.indicatorId === indicator.id);
  if (cveLink) {
    pushSuggestion(list, seen, {
      id: `cve_${cveLink.cveId}`,
      label: `Linked ${cveLink.cveId}`,
      prompt: `open ${cveLink.cveId}`,
    });
  }

  if (indicator.activityClass && indicator.activityClass !== "unknown") {
    const activity = indicator.activityClass.replace(/_/g, " ");
    pushSuggestion(list, seen, {
      id: `activity_${indicator.activityClass}`,
      label: `Same activity: ${activity}`,
      prompt: `${activity} indicators`,
    });
  }

  const tag = indicator.tags?.find((entry) => entry.length > 2);
  if (tag) {
    pushSuggestion(list, seen, {
      id: `tag_${tag}`,
      label: `Tagged ${tag}`,
      prompt: `indicators tagged ${tag}`,
    });
  }

  if (context.indicatorTab !== "intelligence") {
    pushSuggestion(list, seen, {
      id: "intel_tab",
      label: "Open Intelligence tab",
      prompt: "show intelligence tab",
    });
  }
}

function caseSuggestions(input: {
  context: AgentPageContext;
  material: AgentContextMaterial;
  indicators: IndicatorSlice[];
  list: AgentContextSuggestion[];
  seen: Set<string>;
}): void {
  const caseId = input.context.routeCaseId;
  if (!caseId) return;

  const record = input.material.cases.find((entry) => entry.id === caseId);
  if (!record) return;

  const firstIndicatorId = record.indicatorIds[0];
  const indicator = findIndicator(firstIndicatorId, input.indicators);
  if (indicator) {
    pushSuggestion(input.list, input.seen, {
      id: "case_open_indicator",
      label: `Open ${indicator.value}`,
      prompt: `open ${indicator.value}`,
    });
    pushSuggestion(input.list, input.seen, {
      id: "case_enrich",
      label: "Enrich case indicator",
      prompt: `enrich ${indicator.value}`,
    });
  }

  pushSuggestion(input.list, input.seen, {
    id: "case_report",
    label: "Report for case IOC",
    prompt: indicator
      ? `generate a report for ${indicator.value}`
      : "generate a report for this case",
  });
}

function threatGroupSuggestions(input: {
  context: AgentPageContext;
  list: AgentContextSuggestion[];
  seen: Set<string>;
}): void {
  const groupId = input.context.routeThreatGroupId ?? input.context.focus?.id;
  const name =
    extractBold(input.context.focusMaterial?.headline) ??
    input.context.focusMaterial?.id ??
    groupId;
  if (!name) return;

  pushSuggestion(input.list, input.seen, {
    id: "tg_indicators",
    label: `${name} indicators`,
    prompt: `${name} indicators`,
  });

  pushSuggestion(input.list, input.seen, {
    id: "tg_clusters",
    label: "View clusters",
    prompt: "take me to clusters",
  });
}

function clusterSuggestions(input: {
  context: AgentPageContext;
  list: AgentContextSuggestion[];
  seen: Set<string>;
}): void {
  const name =
    extractBold(input.context.focusMaterial?.headline) ??
    input.context.focusMaterial?.id ??
    input.context.routeClusterId;
  if (!name) return;

  pushSuggestion(input.list, input.seen, {
    id: "cluster_search",
    label: `Search ${name}`,
    prompt: `show indicators in ${name}`,
  });
}

function vulnerabilitySuggestions(input: {
  context: AgentPageContext;
  material: AgentContextMaterial;
  indicators: IndicatorSlice[];
  list: AgentContextSuggestion[];
  seen: Set<string>;
}): void {
  const focusId = input.context.focus?.id;
  const vuln = input.material.vulnerabilities.find((entry) => entry.id === focusId);
  const cveId = vuln?.cveId ?? focusId;
  if (!cveId) return;

  const link = input.material.indicatorCveLinks.find((entry) => entry.cveId === cveId);
  const linkedIndicator = link
    ? findIndicator(link.indicatorId, input.indicators)
    : undefined;

  if (linkedIndicator) {
    pushSuggestion(input.list, input.seen, {
      id: "vuln_open_indicator",
      label: `Open ${linkedIndicator.value}`,
      prompt: `open ${linkedIndicator.value}`,
    });
  }

  pushSuggestion(input.list, input.seen, {
    id: "vuln_search",
    label: "Indicators for this CVE",
    prompt: `indicators linked to ${cveId}`,
  });
}

function surfaceSuggestions(context: AgentPageContext): AgentContextSuggestion[] {
  if (context.surface === "dashboards") {
    if (context.dashboardView === "patterns") {
      return [{ id: "patterns", label: "Patterns this week", prompt: "patterns this week" }];
    }
    if (context.dashboardView === "trends") {
      return [{ id: "trends", label: "30-day trends", prompt: "show 90 day trends" }];
    }
    return [
      {
        id: "live_high",
        label: "High severity (24h)",
        prompt: "high severity indicators last 24 hours",
      },
    ];
  }

  if (context.surface === "workbench" && context.workbenchQuery) {
    return [
      {
        id: "refine_search",
        label: "Add severity filter",
        prompt: `${context.workbenchQuery} high severity`,
      },
    ];
  }

  if (context.surface === "intelligence") {
    if (context.intelligenceTab === "threat-groups") {
      return [{ id: "intel_tg", label: "Browse threat actors", prompt: "take me to threat actors" }];
    }
    if (context.intelligenceTab === "clusters") {
      return [{ id: "intel_clusters", label: "Infrastructure clusters", prompt: "take me to clusters" }];
    }
  }

  if (context.surface === "enterprise_lookup") {
    return [
      {
        id: "lookup_help",
        label: "Lookup vs inventory",
        prompt: "how does lookup work?",
      },
      {
        id: "lookup_example",
        label: "Look up an IP",
        prompt: "look up 203.0.113.50",
      },
      {
        id: "lookup_abilities",
        label: "What can you help with?",
        prompt: "what can you help with?",
      },
    ];
  }

  if (context.surface === "ire") {
    return [
      {
        id: "ire_list",
        label: "What's in my IRE?",
        prompt: "what's in my IRE?",
      },
      {
        id: "ire_note",
        label: "Create a note",
        prompt: "create a note in IRE called Working hypothesis",
      },
      {
        id: "ire_help",
        label: "What is IRE?",
        prompt: "what is the individual research environment?",
      },
    ];
  }

  return AGENT_CHAT_STARTER_PROMPTS.map((prompt, index) => ({
    id: `starter_${index}`,
    label: promptLabel(prompt),
    prompt,
  }));
}

function extractBold(text: string | undefined): string | undefined {
  if (!text) return undefined;
  const match = text.match(/\*\*(.+?)\*\*/);
  return match?.[1];
}

function promptLabel(prompt: string): string {
  if (prompt.length <= 36) return prompt;
  return `${prompt.slice(0, 33)}…`;
}

function padWithStarters(
  list: AgentContextSuggestion[],
  seen: Set<string>
): AgentContextSuggestion[] {
  for (const prompt of AGENT_CHAT_STARTER_PROMPTS) {
    if (list.length >= MAX_SUGGESTIONS) break;
    pushSuggestion(list, seen, {
      id: `starter_${prompt}`,
      label: promptLabel(prompt),
      prompt,
    });
  }
  return list;
}

export function buildAgentContextSuggestions(input: {
  context: AgentPageContext;
  material: AgentContextMaterial;
  indicators: IndicatorSlice[];
  threatGroups?: Array<Pick<ThreatGroup, "id" | "canonicalName">>;
  lookupResearch?: AgentLookupResearchContext | null;
  lastAssistantMessage?: string | null;
}): AgentContextSuggestion[] {
  if (input.context.surface === "analyst_ide") {
    return buildLookupAgentSuggestions({
      context: input.context,
      research: input.lookupResearch ?? null,
      lastAssistantMessage: input.lastAssistantMessage,
    });
  }

  const followUps = input.lastAssistantMessage
    ? extractMessageFollowUpSuggestions(input.lastAssistantMessage)
    : [];
  if (followUps.length > 0) {
    return followUps.slice(0, MAX_SUGGESTIONS);
  }

  const list: AgentContextSuggestion[] = [];
  const seen = new Set<string>();
  const threatGroups = input.threatGroups ?? input.material.threatGroups;

  const focus = input.context.focus;
  const indicator =
    focus?.kind === "indicator"
      ? findIndicator(focus.id, input.indicators)
      : findIndicator(input.context.routeIndicatorId, input.indicators);

  if (indicator) {
    indicatorSuggestions({
      indicator,
      context: input.context,
      material: input.material,
      indicators: input.indicators,
      threatGroups,
      list,
      seen,
    });
  } else if (input.context.caseMaterial || input.context.routeCaseId) {
    caseSuggestions({
      context: input.context,
      material: input.material,
      indicators: input.indicators,
      list,
      seen,
    });
  } else if (focus?.kind === "threat_group" || input.context.routeThreatGroupId) {
    threatGroupSuggestions({ context: input.context, list, seen });
  } else if (focus?.kind === "cluster" || input.context.routeClusterId) {
    clusterSuggestions({ context: input.context, list, seen });
  } else if (focus?.kind === "vulnerability") {
    vulnerabilitySuggestions({
      context: input.context,
      material: input.material,
      indicators: input.indicators,
      list,
      seen,
    });
  }

  if (list.length === 0) {
    return surfaceSuggestions(input.context).slice(0, MAX_SUGGESTIONS);
  }

  return padWithStarters(list, seen).slice(0, MAX_SUGGESTIONS);
}

/** One-line empty-state headline from current view. */
export function agentSuggestionHeadline(
  context: AgentPageContext,
  lookupResearch?: AgentLookupResearchContext | null
): string {
  if (context.surface === "analyst_ide") {
    return lookupSuggestionHeadline(context, lookupResearch ?? null);
  }
  return contextGrounding(context) ?? "Investigation assistant";
}
