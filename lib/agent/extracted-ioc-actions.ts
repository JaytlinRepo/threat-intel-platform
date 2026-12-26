/**
 * Propose agent follow-through actions from extracted IOCs — surface-aware so
 * Lookup opens sessions/collections while enterprise submits or opens records.
 */

import { enterpriseLookupHref } from "@/lib/enterprise-lookup/paths";
import type { Indicator, IndicatorType } from "@/lib/types";
import type { ExtractedIoc } from "./attachments";
import type { AgentProposedAction } from "./types";

function newActionId(): string {
  return `act_${Math.random().toString(36).slice(2, 10)}`;
}

function findExistingIndicator(
  indicators: Indicator[] | undefined,
  ioc: ExtractedIoc
): Indicator | undefined {
  const needle = ioc.value.trim().toLowerCase();
  return indicators?.find(
    (row) => row.type === ioc.type && row.value.trim().toLowerCase() === needle
  );
}

/** Lookup: open session / bulk collection from extracted IOCs. */
export function lookupProposedActionsFromExtractedIocs(
  iocs: ExtractedIoc[],
  options?: { iocLikeUrl?: string; newId?: () => string }
): AgentProposedAction[] {
  const newId = options?.newId ?? newActionId;
  const actions: AgentProposedAction[] = [];

  if (iocs.length > 0) {
    actions.push({
      id: newId(),
      kind: "lookup_open_session",
      label:
        iocs.length >= 3
          ? `Create a collection from ${iocs.length} indicators`
          : `Look up ${iocs.length} indicator${iocs.length === 1 ? "" : "s"}`,
      ...(iocs.length >= 3
        ? { detail: "Runs a bulk lookup of up to 100 indicators (Analyst plan). Results are not saved." }
        : {}),
      payload: { value: iocs.map((i) => i.value).join(", ") },
    });
  }

  if (options?.iocLikeUrl) {
    actions.push({
      id: newId(),
      kind: "lookup_open_session",
      label: `Look up ${options.iocLikeUrl} as an indicator`,
      payload: { value: options.iocLikeUrl },
    });
  }

  return actions;
}

/** Enterprise: submit missing IOCs or open existing tenant records. */
export function platformProposedActionsFromExtractedIocs(
  iocs: ExtractedIoc[],
  options?: {
    indicators?: Indicator[];
    iocLikeUrl?: string;
    newId?: () => string;
  }
): AgentProposedAction[] {
  const newId = options?.newId ?? newActionId;
  const actions: AgentProposedAction[] = [];
  const indicators = options?.indicators;

  if (iocs.length === 1) {
    const ioc = iocs[0]!;
    const existing = findExistingIndicator(indicators, ioc);
    if (existing) {
      actions.push({
        id: newId(),
        kind: "open_entity",
        label: `Open ${ioc.value}`,
        detail: "Already in your tenant inventory",
        payload: { kind: "indicator", id: existing.id },
      });
      actions.push({
        id: newId(),
        kind: "enrich_indicator",
        label: `Enrich ${ioc.value}`,
        payload: { indicatorId: existing.id },
      });
    } else {
      actions.push({
        id: newId(),
        kind: "submit_indicator",
        label: `Submit ${ioc.value}`,
        detail: "Opens validation with this IOC pre-filled",
        payload: { type: ioc.type as IndicatorType, value: ioc.value },
      });
    }
    actions.push({
      id: newId(),
      kind: "navigate",
      label: `Research ${ioc.value} in Lookup`,
      detail: "Personal research — not inventory",
      payload: { href: enterpriseLookupHref(ioc.value) },
    });
  } else if (iocs.length > 1) {
    const first = iocs[0]!;
    const existing = findExistingIndicator(indicators, first);
    if (existing) {
      actions.push({
        id: newId(),
        kind: "open_entity",
        label: `Open ${first.value}`,
        detail: `${iocs.length} IOCs extracted — start with this one`,
        payload: { kind: "indicator", id: existing.id },
      });
    }
    actions.push({
      id: newId(),
      kind: "submit_indicator",
      label: `Submit ${first.value}`,
      detail: `${iocs.length} IOCs extracted — open submission for the first`,
      payload: { type: first.type, value: first.value },
    });
    actions.push({
      id: newId(),
      kind: "run_search",
      label: `Search workbench for extracted IOCs`,
      payload: {
        query: iocs
          .slice(0, 5)
          .map((i) => i.value)
          .join(" "),
        tab: "/workbench/indicators",
      },
    });
  }

  if (options?.iocLikeUrl) {
    actions.push({
      id: newId(),
      kind: "submit_indicator",
      label: `Submit article URL as indicator`,
      payload: { type: "url", value: options.iocLikeUrl },
    });
  }

  return actions;
}

/** Enterprise Lookup page: personal research only — never submit to inventory. */
export function enterpriseResearchProposedActionsFromExtractedIocs(
  iocs: ExtractedIoc[],
  options?: { iocLikeUrl?: string; newId?: () => string }
): AgentProposedAction[] {
  const newId = options?.newId ?? newActionId;
  const actions: AgentProposedAction[] = [];

  if (iocs.length === 1) {
    const ioc = iocs[0]!;
    actions.push({
      id: newId(),
      kind: "lookup_open_session",
      label: `Look up ${ioc.value}`,
      detail: "Personal research — not inventory",
      payload: { value: ioc.value },
    });
  } else if (iocs.length > 1) {
    actions.push({
      id: newId(),
      kind: "lookup_open_session",
      label: `Look up ${iocs[0]!.value}`,
      detail: `${iocs.length} IOCs extracted — research the first (not inventory)`,
      payload: { value: iocs[0]!.value },
    });
    for (const ioc of iocs.slice(1, 4)) {
      actions.push({
        id: newId(),
        kind: "navigate",
        label: `Research ${ioc.value}`,
        detail: "Personal research — not inventory",
        payload: { href: enterpriseLookupHref(ioc.value) },
      });
    }
  }

  if (options?.iocLikeUrl) {
    actions.push({
      id: newId(),
      kind: "lookup_open_session",
      label: `Look up ${options.iocLikeUrl}`,
      detail: "Personal research — not inventory",
      payload: { value: options.iocLikeUrl },
    });
  }

  return actions.slice(0, 3);
}

export function proposedActionsFromExtractedIocs(
  surface: string,
  iocs: ExtractedIoc[],
  options?: {
    indicators?: Indicator[];
    iocLikeUrl?: string;
    newId?: () => string;
  }
): AgentProposedAction[] {
  if (surface === "analyst_ide") {
    return lookupProposedActionsFromExtractedIocs(iocs, options);
  }
  if (surface === "enterprise_lookup") {
    return enterpriseResearchProposedActionsFromExtractedIocs(iocs, options);
  }
  return platformProposedActionsFromExtractedIocs(iocs, options);
}
