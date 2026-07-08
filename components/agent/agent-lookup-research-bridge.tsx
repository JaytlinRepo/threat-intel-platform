"use client";

import { useEffect } from "react";
import { useAgent } from "@/components/agent/agent-provider";
import { useIdeLookup } from "@/components/ide/ide-lookup-context";
import { ideLookupAction } from "@/lib/ide/actions";
import { buildAgentLookupResearchContext } from "@/lib/agent/lookup-research-context";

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
        history: lookup.history,
        tabs: lookup.tabs,
        activeId: lookup.activeId,
      })
    );

    registerLookupExecutor({
      runLookup: (value) => lookup.runLookup(value),
      openSession: (sessionId) => lookup.openSession(sessionId),
      runCompare: (left, right) => lookup.runCompare(left, right),
      refreshSession: async (sessionId) => {
        const historyRow = lookup.history.find((entry) => entry.id === sessionId);
        const lookupTab = lookup.tabs.find(
          (tab): tab is Extract<(typeof lookup.tabs)[number], { kind: "lookup" }> =>
            tab.kind === "lookup" && tab.sessionId === sessionId
        );
        const value = lookupTab?.session.normalizedValue ?? historyRow?.normalizedValue;
        if (!value) {
          throw new Error("Lookup session not found.");
        }
        const record = await ideLookupAction({ value, refresh: true });
        await lookup.openSession(record.id);
      },
    });

    return () => {
      registerLookupResearch(null);
      registerLookupExecutor(null);
    };
  }, [lookup, registerLookupResearch, registerLookupExecutor]);

  return null;
}
