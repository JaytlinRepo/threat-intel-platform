"use client";

import { useEffect } from "react";
import { useAgent } from "@/components/agent/agent-provider";
import { useEnterpriseLookup } from "@/components/research/enterprise-lookup-provider";
import { buildAgentLookupResearchFromEnterpriseSession } from "@/lib/agent/lookup-research-context";

/**
 * Syncs enterprise `/research` personal Lookup into the agent — session snapshot
 * + executor for look-up / refresh / reopen. Compare is unsupported here.
 */
export function AgentEnterpriseLookupResearchBridge() {
  const lookup = useEnterpriseLookup();
  const { registerLookupResearch, registerLookupExecutor } = useAgent();
  const { session, history, runLookup, openSession, refreshSession } = lookup;

  useEffect(() => {
    registerLookupResearch(
      buildAgentLookupResearchFromEnterpriseSession({
        session,
        history,
      })
    );

    registerLookupExecutor({
      runLookup: async (value) => {
        await runLookup(value);
      },
      openSession: async (sessionId) => {
        await openSession(sessionId);
      },
      refreshSession: async (sessionId) => {
        await refreshSession(sessionId);
      },
      runCompare: async () => {
        throw new Error("Compare is not available in enterprise Lookup");
      },
    });

    return () => {
      registerLookupResearch(null);
      registerLookupExecutor(null);
    };
  }, [
    session,
    history,
    runLookup,
    openSession,
    refreshSession,
    registerLookupResearch,
    registerLookupExecutor,
  ]);

  return null;
}
