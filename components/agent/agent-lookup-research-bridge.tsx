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

  useEffect(() => {
    if (!lookup) {
      registerLookupResearch(null);
      registerLookupExecutor(null);
      return;
    }

    registerLookupResearch(
      buildAgentLookupResearchContext({
        history: indicatorHistoryForSuggest(lookup.history),
        tabs: lookup.tabs,
        activeId: lookup.activeId,
      })
    );

    registerLookupExecutor({
      runLookup: (value) => lookup.runLookup(value),
      openSession: async (sessionId) => {
        await lookup.openHistoryEntry({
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
      runCompare: (left, right) => lookup.runCompare(left, right),
      refreshSession: (sessionId) => lookup.refreshSessionEnrichment(sessionId),
    });

    return () => {
      registerLookupResearch(null);
      registerLookupExecutor(null);
    };
  }, [lookup, registerLookupResearch, registerLookupExecutor]);

  return null;
}
