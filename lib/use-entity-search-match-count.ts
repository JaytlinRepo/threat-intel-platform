"use client";

import { useMemo } from "react";
import { useStore } from "@/lib/store";
import type { WorkbenchEntityTab } from "@/lib/workbench-tabs";
import {
  hasWorkbenchListFilters,
  type WorkbenchListQuery,
} from "@/lib/workbench-list-query";
import {
  filterCampaigns,
  filterCases,
  filterPlatformEvents,
  filterSourceDocuments,
} from "@/lib/workbench-entity-search";

/** Count entities matching a workbench list query on the active tab. */
export function useEntitySearchMatchCount(
  query: WorkbenchListQuery,
  tab: WorkbenchEntityTab | null,
  opts?: { enabled?: boolean }
): number {
  const indicators = useStore((s) => s.indicators);
  const threatGroups = useStore((s) => s.threatGroups);
  const sourceDocuments = useStore((s) => s.sourceDocuments);
  const campaigns = useStore((s) => s.campaigns);
  const cases = useStore((s) => s.cases);
  const events = useStore((s) => s.events);
  const users = useStore((s) => s.users);

  return useMemo(() => {
    if (opts?.enabled === false || !tab || !hasWorkbenchListFilters(query)) return 0;

    switch (tab) {
      case "/workbench/groups":
        return filterSourceDocuments(sourceDocuments, indicators, threatGroups, query).length;
      case "/workbench/campaigns":
        return filterCampaigns(campaigns, threatGroups, query).length;
      case "/workbench/cases":
        return filterCases(cases, query, indicators).length;
      case "/workbench/events":
        return filterPlatformEvents(events, users, query).length;
      default:
        return 0;
    }
  }, [
    query,
    tab,
    opts?.enabled,
    indicators,
    threatGroups,
    sourceDocuments,
    campaigns,
    cases,
    events,
    users,
  ]);
}
