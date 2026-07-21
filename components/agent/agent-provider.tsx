"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { buildAgentPageContext } from "@/lib/agent/context";
import { filterIndicatorRelatedVulnerabilities } from "@/lib/vulnerabilities/grounding";
import { buildAgentContextSuggestions } from "@/lib/agent/context-suggestions";
import type { AgentContextSuggestion } from "@/lib/agent/context-suggestions";
import type { AgentLookupResearchContext } from "@/lib/agent/lookup-research-context";
import {
  buildAgentIreWorkspaceContext,
  type AgentIreWorkspaceContext,
} from "@/lib/agent/ire-research-context";
import type { LookupAgentExecutor } from "@/lib/agent/lookup-executor";
import type {
  AgentMessage,
  AgentPageContext,
  AgentPermissionMode,
  AgentThinkingState,
  AgentThread,
} from "@/lib/agent/types";
import { useDesktopResearchContext } from "@/lib/desktop/use-desktop-research-context";
import type { AgentAttachment } from "@/lib/agent/attachments";
import { useIdeLookup } from "@/components/ide/ide-lookup-context";
import { useEntityOverlay } from "@/components/shell/entity-overlay";
import { useStore, useSourcesMap } from "@/lib/store";
import {
  ensureAnalystDirectoryHydrated,
  useAnalystDirectoryStore,
} from "@/lib/analyst-directory-store";
import { useAgentInflight } from "@/components/agent/use-agent-inflight";
import { useAgentSession } from "@/components/agent/use-agent-session";
import { useAgentActions } from "@/components/agent/use-agent-actions";
import { useAgentToolLoop } from "@/components/agent/use-agent-tool-loop";
import { useAgentSend } from "@/components/agent/use-agent-send";

interface AgentContextValue {
  open: boolean;
  expanded: boolean;
  panelWidth: number;
  permission: AgentPermissionMode;
  selectedModel: string;
  threads: AgentThread[];
  activeThreadId: string;
  messages: AgentMessage[];
  context: AgentPageContext;
  contextSuggestions: AgentContextSuggestion[];
  lookupResearch: AgentLookupResearchContext | null;
  ireWorkspace: AgentIreWorkspaceContext | null;
  busy: boolean;
  thinking: AgentThinkingState | null;
  setOpen: (open: boolean) => void;
  toggleOpen: () => void;
  setExpanded: (expanded: boolean) => void;
  setPanelWidth: (width: number) => void;
  commitPanelWidth: (width: number) => void;
  setPermission: (permission: AgentPermissionMode) => void;
  setSelectedModel: (modelId: string) => void;
  sendMessage: (text: string, attachments?: AgentAttachment[]) => void;
  /** Cancel the in-flight agent turn — discards the pending reply and re-enables
   *  the composer (the user submitted, then changed their mind). */
  stopAgent: () => void;
  approveAction: (messageId: string, actionId: string) => void;
  rejectAction: (messageId: string, actionId: string) => void;
  clearThread: () => void;
  createThread: () => void;
  switchThread: (threadId: string) => void;
  closeThread: (threadId: string) => void;
  registerLookupResearch: (research: AgentLookupResearchContext | null) => void;
  registerLookupExecutor: (executor: LookupAgentExecutor | null) => void;
}

const AgentContext = createContext<AgentContextValue | null>(null);

export function AgentProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  // Prefer the query string over URLSearchParams object identity — a new
  // ReadonlyURLSearchParams each render rebuilds context and thrash-renders
  // Radix asChild consumers (composeRefs max update depth).
  const searchKey = searchParams.toString();
  const lookup = useIdeLookup();
  const refreshUsage = lookup?.refreshUsage;
  const { stack } = useEntityOverlay();
  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const sourcesById = useSourcesMap();
  const allVulnerabilities = useStore((s) => s.vulnerabilities);
  const indicatorCveLinks = useStore((s) => s.indicatorCveLinks ?? []);
  const cases = useStore((s) => s.cases);
  const vulnerabilities = useMemo(
    () => filterIndicatorRelatedVulnerabilities(allVulnerabilities, indicatorCveLinks),
    [allVulnerabilities, indicatorCveLinks]
  );
  const threatGroups = useStore((s) => s.threatGroups);
  const clusterDefinitions = useStore((s) => s.clusterDefinitions);
  const dispositions = useStore((s) => s.dispositions);
  const integrations = useStore((s) => s.integrations);
  const integrationSyncEvents = useStore((s) => s.integrationSyncEvents);
  const intelligenceRequirements = useStore((s) => s.intelligenceRequirements);
  const watchlists = useStore((s) => s.watchlists);
  const currentTenantId = useStore((s) => s.currentTenantId);
  const addCase = useStore((s) => s.addCase);
  const appendAudit = useStore((s) => s.appendAudit);
  const addIndicatorReport = useStore((s) => s.addIndicatorReport);
  const applyIndicatorEnrichment = useStore((s) => s.applyIndicatorEnrichment);
  const lookupExecutorRef = useRef<LookupAgentExecutor | null>(null);
  const [lookupResearch, setLookupResearch] = useState<AgentLookupResearchContext | null>(null);
  const desktopResearch = useDesktopResearchContext();

  const currentUserId = useStore((s) => s.currentUserId);
  const ireWorkspaceRaw = useAnalystDirectoryStore((s) => s.workspace);
  const ireHydrated = useAnalystDirectoryStore((s) => s.hydrated);
  const ireStoreTenantId = useAnalystDirectoryStore((s) => s.tenantId);
  const ireStoreUserId = useAnalystDirectoryStore((s) => s.userId);

  useEffect(() => {
    if (currentTenantId && currentUserId) {
      ensureAnalystDirectoryHydrated(currentTenantId, currentUserId);
    }
  }, [currentTenantId, currentUserId]);

  const ireWorkspace = useMemo(() => {
    if (
      !ireHydrated ||
      !currentTenantId ||
      !currentUserId ||
      ireStoreTenantId !== currentTenantId ||
      ireStoreUserId !== currentUserId
    ) {
      return null;
    }
    return buildAgentIreWorkspaceContext(ireWorkspaceRaw);
  }, [
    ireHydrated,
    ireWorkspaceRaw,
    currentTenantId,
    currentUserId,
    ireStoreTenantId,
    ireStoreUserId,
  ]);

  const { inflight, setInflight, thinkingTimerRef, inflightAbortRef, cancelInflight, reportMilestone } =
    useAgentInflight();

  const {
    open,
    expanded,
    panelWidth,
    permission,
    selectedModel,
    threads,
    activeThreadId,
    activeThreadIdRef,
    setOpen,
    toggleOpen,
    setExpanded,
    setPanelWidth,
    commitPanelWidth,
    setPermission,
    setSelectedModel,
    updateThreadMessages,
    clearThread,
    createThread,
    switchThread,
    closeThread,
  } = useAgentSession({ currentTenantId, cancelInflight });

  const messages = useMemo(() => {
    return threads.find((thread) => thread.id === activeThreadId)?.messages ?? [];
  }, [threads, activeThreadId]);

  const busy = inflight?.threadId === activeThreadId;
  const thinking = inflight?.threadId === activeThreadId ? inflight.thinking : null;

  const overlayStack = useMemo(
    () => stack.map((entry) => ({ kind: entry.kind, id: entry.id })),
    [stack]
  );

  const context = useMemo(
    () =>
      buildAgentPageContext({
        pathname,
        searchParams: new URLSearchParams(searchKey),
        overlayStack,
        material: {
          indicators,
          vulnerabilities,
          indicatorCveLinks,
          cases,
          threatGroups,
          clusterDefinitions,
        },
        desktopResearchMaterial: desktopResearch.agentMaterial,
      }),
    [
      pathname,
      searchKey,
      overlayStack,
      indicators,
      vulnerabilities,
      indicatorCveLinks,
      cases,
      threatGroups,
      clusterDefinitions,
      desktopResearch.agentMaterial,
    ]
  );

  const lastAssistantMessage = useMemo(() => {
    for (let index = messages.length - 1; index >= 0; index -= 1) {
      const message = messages[index];
      if (message?.role === "assistant" && message.content.trim()) {
        return message.content;
      }
    }
    return null;
  }, [messages]);

  const contextSuggestions = useMemo(
    () =>
      buildAgentContextSuggestions({
        context,
        material: {
          indicators,
          vulnerabilities,
          indicatorCveLinks,
          cases,
          threatGroups,
          clusterDefinitions,
        },
        indicators,
        threatGroups,
        lookupResearch,
        lastAssistantMessage,
      }),
    [context, indicators, vulnerabilities, indicatorCveLinks, cases, threatGroups, clusterDefinitions, lookupResearch, lastAssistantMessage]
  );

  const registerLookupResearch = useCallback(
    (research: AgentLookupResearchContext | null) => {
      setLookupResearch((previous) => {
        if (previous === research) return previous;
        if (!previous && !research) return previous;
        const prevId = previous?.activeSession?.sessionId ?? null;
        const nextId = research?.activeSession?.sessionId ?? null;
        const prevHistory = previous?.recentHistory.map((row) => row.sessionId).join(",") ?? "";
        const nextHistory = research?.recentHistory.map((row) => row.sessionId).join(",") ?? "";
        const prevEnrich = previous?.activeSession?.hasEnrichment ?? false;
        const nextEnrich = research?.activeSession?.hasEnrichment ?? false;
        const prevTab = previous?.activeTabKind ?? null;
        const nextTab = research?.activeTabKind ?? null;
        // Reference tabs (CVE / malware dossier) carry activeTabKind=null and differ
        // only in activeReference / activeMalware — include them or switching between
        // two reference tabs is dropped and the agent keeps stale context.
        const refSig = (r: AgentLookupResearchContext | null) =>
          r?.activeReference ? `${r.activeReference.kind}:${r.activeReference.label}` : null;
        const malSig = (r: AgentLookupResearchContext | null) =>
          r?.activeMalware ? `${r.activeMalware.printable}:${r.activeMalware.iocs.length}` : null;
        if (
          prevId === nextId &&
          prevHistory === nextHistory &&
          prevEnrich === nextEnrich &&
          prevTab === nextTab &&
          refSig(previous) === refSig(research) &&
          malSig(previous) === malSig(research) &&
          Boolean(previous) === Boolean(research)
        ) {
          return previous;
        }
        return research;
      });
    },
    []
  );

  const registerLookupExecutor = useCallback((executor: LookupAgentExecutor | null) => {
    lookupExecutorRef.current = executor;
  }, []);

  const { runAction, approveAction, rejectAction } = useAgentActions({
    threads,
    activeThreadIdRef,
    lookupExecutorRef,
    updateThreadMessages,
    addCase,
    appendAudit,
    addIndicatorReport,
    applyIndicatorEnrichment,
  });

  const { deliverReply, deliverAttachmentReply, deliverArticleReply } = useAgentToolLoop({
    pathname,
    context,
    indicators,
    evidence,
    sourcesById,
    threads,
    vulnerabilities,
    indicatorCveLinks,
    cases,
    threatGroups,
    clusterDefinitions,
    dispositions,
    integrations,
    integrationSyncEvents,
    intelligenceRequirements,
    watchlists,
    lookupResearch,
    ireWorkspace,
    permission,
    updateThreadMessages,
    runAction,
    reportMilestone,
    setInflight,
  });

  const { sendMessage } = useAgentSend({
    pathname,
    context,
    indicators,
    lookupResearch,
    inflight,
    activeThreadIdRef,
    inflightAbortRef,
    thinkingTimerRef,
    setInflight,
    cancelInflight,
    refreshUsage,
    updateThreadMessages,
    deliverReply,
    deliverAttachmentReply,
    deliverArticleReply,
  });

  const value = useMemo(
    () => ({
      open,
      expanded,
      panelWidth,
      permission,
      selectedModel,
      threads,
      activeThreadId,
      messages,
      context,
      contextSuggestions,
      lookupResearch,
      ireWorkspace,
      busy,
      thinking,
      setOpen,
      toggleOpen,
      setExpanded,
      setPanelWidth,
      commitPanelWidth,
      setPermission,
      setSelectedModel,
      sendMessage,
      stopAgent: cancelInflight,
      approveAction,
      rejectAction,
      clearThread,
      createThread,
      switchThread,
      closeThread,
      registerLookupResearch,
      registerLookupExecutor,
    }),
    [
      open,
      expanded,
      panelWidth,
      permission,
      selectedModel,
      threads,
      activeThreadId,
      messages,
      context,
      contextSuggestions,
      lookupResearch,
      ireWorkspace,
      busy,
      thinking,
      setOpen,
      toggleOpen,
      setExpanded,
      setPanelWidth,
      commitPanelWidth,
      setPermission,
      setSelectedModel,
      sendMessage,
      cancelInflight,
      approveAction,
      rejectAction,
      clearThread,
      createThread,
      switchThread,
      closeThread,
      registerLookupResearch,
      registerLookupExecutor,
    ]
  );

  return <AgentContext.Provider value={value}>{children}</AgentContext.Provider>;
}

export function useAgent(): AgentContextValue {
  const ctx = useContext(AgentContext);
  if (!ctx) throw new Error("useAgent must be used within AgentProvider");
  return ctx;
}

export function useAgentOptional(): AgentContextValue | null {
  return useContext(AgentContext);
}
