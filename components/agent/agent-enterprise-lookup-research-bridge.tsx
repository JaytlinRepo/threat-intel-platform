"use client";

import { useEffect, useRef } from "react";
import { useAgent } from "@/components/agent/agent-provider";
import { useEnterpriseLookup } from "@/components/research/enterprise-lookup-provider";
import { buildAgentLookupResearchFromEnterpriseSession } from "@/lib/agent/lookup-research-context";

/**
 * Syncs enterprise `/research` personal Lookup into the agent — session snapshot
 * + executor for look-up / refresh / reopen. Compare is unsupported here.
 *
 * Avoid clearing research on every dependency change (that setState churn can
 * remount consumers and blow Radix ref composition). Only clear on unmount.
 */
export function AgentEnterpriseLookupResearchBridge() {
  const lookup = useEnterpriseLookup();
  const { registerLookupResearch, registerLookupExecutor } = useAgent();
  const { session, history, runLookup, openSession, refreshSession } = lookup;

  const runLookupRef = useRef(runLookup);
  const openSessionRef = useRef(openSession);
  const refreshSessionRef = useRef(refreshSession);
  runLookupRef.current = runLookup;
  openSessionRef.current = openSession;
  refreshSessionRef.current = refreshSession;

  const lastFingerprintRef = useRef<string>("");

  useEffect(() => {
    const sessionId = session?.id ?? "";
    const historyKey = history.map((row) => row.id).join(",");
    const hasEnrichment = Boolean(session?.enrichment);
    const fingerprint = `${sessionId}|${historyKey}|${hasEnrichment}`;
    if (lastFingerprintRef.current === fingerprint) return;
    lastFingerprintRef.current = fingerprint;

    registerLookupResearch(
      buildAgentLookupResearchFromEnterpriseSession({
        session,
        history,
      })
    );
  }, [session, history, registerLookupResearch]);

  useEffect(() => {
    registerLookupExecutor({
      runLookup: async (value) => {
        await runLookupRef.current(value);
      },
      openSession: async (sessionId) => {
        await openSessionRef.current(sessionId);
      },
      refreshSession: async (sessionId) => {
        await refreshSessionRef.current(sessionId);
      },
      runCompare: async () => {
        throw new Error("Compare is not available in enterprise Lookup");
      },
    });

    return () => {
      registerLookupExecutor(null);
    };
  }, [registerLookupExecutor]);

  useEffect(() => {
    return () => {
      registerLookupResearch(null);
      registerLookupExecutor(null);
    };
  }, [registerLookupResearch, registerLookupExecutor]);

  return null;
}
