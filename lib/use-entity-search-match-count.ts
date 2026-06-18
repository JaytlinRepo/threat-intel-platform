"use client";

import { useMemo } from "react";
import { computeClusters } from "@/lib/clusters";
import { useStore, useSourcesMap } from "@/lib/store";
import type { WorkbenchEntityTab } from "@/lib/workbench-tabs";
import {
  hasWorkbenchListFilters,
  type WorkbenchListQuery,
} from "@/lib/workbench-list-query";
import {
  filterCampaigns,
  filterCases,
  filterClusters,
  filterPlatformEvents,
  filterWatchlists,
} from "@/lib/workbench-entity-search";

/** Count entities matching a workbench list query on the active tab. */
export function useEntitySearchMatchCount(
  query: WorkbenchListQuery,
  tab: WorkbenchEntityTab | null,
  opts?: { enabled?: boolean }
): number {
  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const threatGroups = useStore((s) => s.threatGroups);
  const clusterDefinitions = useStore((s) => s.clusterDefinitions);
  const campaigns = useStore((s) => s.campaigns);
  const cases = useStore((s) => s.cases);
  const events = useStore((s) => s.events);
  const users = useStore((s) => s.users);
  const watchlists = useStore((s) => s.watchlists);
  const sources = useSourcesMap();

  return useMemo(() => {
    if (opts?.enabled === false || !tab || !hasWorkbenchListFilters(query)) return 0;

    switch (tab) {
      case "/workbench/groups": {
        const clusters = computeClusters(
          indicators,
          evidence,
          sources,
          threatGroups,
          clusterDefinitions
        );
        return filterClusters(clusters, indicators, threatGroups, query).length;
      }
      case "/workbench/campaigns":
        return filterCampaigns(campaigns, threatGroups, query).length;
      case "/workbench/cases":
        return filterCases(cases, query, indicators).length;
      case "/workbench/events":
        return filterPlatformEvents(events, users, query).length;
      case "/workbench/watchlists":
        return filterWatchlists(watchlists, query).length;
      default:
        return 0;
    }
  }, [
    query,
    tab,
    opts?.enabled,
    indicators,
    evidence,
    threatGroups,
    clusterDefinitions,
    campaigns,
    cases,
    events,
    users,
    watchlists,
    sources,
  ]);
}
