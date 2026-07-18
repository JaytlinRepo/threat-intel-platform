"use client";

import { useEffect } from "react";
import { useAgent } from "@/components/agent/agent-provider";
import { useIdeLookup } from "@/components/ide/ide-lookup-context";
import { buildAgentLookupResearchContext } from "@/lib/agent/lookup-research-context";
import { indicatorHistoryForSuggest } from "@/lib/ide/history-entry";

/** Syncs Lookup workspace state into the shared agent provider. */
export function AgentLookupResearchBridge() {
  const lookup = useIdeLookup();
  const { registerLookupResearch, registerLookupExecutor } = useAgent();

  const history = lookup?.history;
  const tabs = lookup?.tabs;
  const activeId = lookup?.activeId;
  const runLookup = lookup?.runLookup;
  const openHistoryEntry = lookup?.openHistoryEntry;
  const runCompare = lookup?.runCompare;
  const refreshSessionEnrichment = lookup?.refreshSessionEnrichment;

  useEffect(() => {
    if (!runLookup || !openHistoryEntry || !runCompare || !refreshSessionEnrichment) {
      registerLookupResearch(null);
      registerLookupExecutor(null);
      return;
    }

    registerLookupResearch(
      buildAgentLookupResearchContext({
        history: indicatorHistoryForSuggest(history ?? []),
        tabs: tabs ?? [],
        activeId: activeId ?? null,
      })
    );

    registerLookupExecutor({
      runLookup: (value) => runLookup(value),
      openSession: async (sessionId) => {
        await openHistoryEntry({
          kind: "indicator",
          id: sessionId,
          indicatorType: "ip",
          value: sessionId,
          normalizedValue: sessionId,
          createdAt: new Date().toISOString(),
          lastViewedAt: new Date().toISOString(),
          verdictChip: null,
        });
      },
      runCompare: (left, right) => runCompare(left, right),
      refreshSession: (sessionId) => refreshSessionEnrichment(sessionId),
    });
  }, [
    history,
    tabs,
    activeId,
    runLookup,
    openHistoryEntry,
    runCompare,
    refreshSessionEnrichment,
    registerLookupResearch,
    registerLookupExecutor,
  ]);

  useEffect(() => {
    return () => {
      registerLookupResearch(null);
      registerLookupExecutor(null);
    };
  }, [registerLookupResearch, registerLookupExecutor]);

  return null;
}
