"use client";

import { useEffect } from "react";
import { useAgent } from "@/components/agent/agent-provider";
import { useIdeLookup } from "@/components/ide/ide-lookup-context";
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
      refreshSession: (sessionId) => lookup.refreshSessionEnrichment(sessionId),
    });

    return () => {
      registerLookupResearch(null);
      registerLookupExecutor(null);
    };
  }, [lookup, registerLookupResearch, registerLookupExecutor]);

  return null;
}
