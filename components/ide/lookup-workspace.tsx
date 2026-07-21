"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Bug, ChevronDown, Columns2, ListChecks, Search, ShieldAlert, X } from "lucide-react";
import { BrandAmbientWash } from "@/components/design-system/brand-surface";
import { AgentLookupResearchBridge } from "@/components/agent/agent-lookup-research-bridge";
import { useIdePanelLayout } from "@/components/ide/ide-panel-layout-context";
import {
  HistoryFeedLibraryPanel,
  HistorySidebarHeader,
} from "@/components/ide/history-feed-library-menu";
import { LookupDetail } from "@/components/ide/lookup-detail";
import { LookupDetailSkeleton } from "@/components/ide/lookup-detail-skeleton";
import { IdeCompareResults } from "@/components/ide/ide-compare-results";
import { LookupBulkSkeleton } from "@/components/ide/lookup-bulk-skeleton";

// Code-split the heavy, conditionally-rendered panels out of the initial
// /lookup bundle — they only render once the analyst opens that kind of tab
// (or sidebar view), so their JS shouldn't load up front.
const CveDossierPanel = dynamic(
  () => import("@/components/ide/cve-dossier-panel").then((m) => m.CveDossierPanel),
  { loading: () => <LookupDetailSkeleton />, ssr: false }
);
const MalwareDossierPanel = dynamic(
  () => import("@/components/ide/malware-dossier-panel").then((m) => m.MalwareDossierPanel),
  { loading: () => <LookupDetailSkeleton />, ssr: false }
);
const LookupBulkResults = dynamic(
  () => import("@/components/ide/lookup-bulk-results").then((m) => m.LookupBulkResults),
  { loading: () => <LookupBulkSkeleton />, ssr: false }
);
const HistorySkillsPanel = dynamic(
  () => import("@/components/ide/history-skills-panel").then((m) => m.HistorySkillsPanel),
  { ssr: false }
);
import { LookupIdleView } from "@/components/ide/lookup-idle-view";
import { LookupWelcomePanel } from "@/components/ide/lookup-welcome-panel";
import { useIdeLookup } from "@/components/ide/ide-lookup-context";
import { LookupCommandPalette } from "@/components/ide/lookup-command-palette";
import { ideHistoryEntryLabel } from "@/lib/ide/history-entry";
import { useLookupHotkeys } from "@/lib/ide/lookup-hotkeys";
import { cn } from "@/lib/utils";

const TAB_ICONS = {
  lookup: Search,
  compare: Columns2,
  bulk: ListChecks,
  cve: ShieldAlert,
  malware: Bug,
} as const;

export function LookupWorkspace() {
  const { historyOpen, sidebarView } = useIdePanelLayout();
  const ctx = useIdeLookup();
  const history = ctx?.history ?? [];
  const collections = ctx?.collections ?? [];
  const showFeedLibrary = sidebarView === "feed_library";
  const showSkills = sidebarView === "skills";

  const [collectionsCollapsed, setCollectionsCollapsed] = useState(false);
  useEffect(() => {
    try {
      setCollectionsCollapsed(localStorage.getItem("vx-collections-collapsed") === "1");
    } catch {
      /* localStorage unavailable — default expanded */
    }
  }, []);
  const toggleCollections = () =>
    setCollectionsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("vx-collections-collapsed", next ? "1" : "0");
      } catch {
        /* ignore */
      }
      return next;
    });

  const [historyQuery, setHistoryQuery] = useState("");

  useLookupHotkeys();

  const historyLines = useMemo(
    () =>
      [...history]
        .map((row) => {
          if (row.kind === "cve") {
            return {
              kind: "cve" as const,
              id: row.id,
              at: row.lastViewedAt,
              label: ideHistoryEntryLabel(row),
              entry: row,
            };
          }
          if (row.kind === "malware") {
            return {
              kind: "malware" as const,
              id: row.id,
              at: row.lastViewedAt,
              label: ideHistoryEntryLabel(row),
              entry: row,
            };
          }
          return {
            kind: "indicator" as const,
            id: row.id,
            at: row.lastViewedAt,
            label: ideHistoryEntryLabel(row),
            verdictChip: row.verdictChip,
            entry: row,
          };
        })
        .sort((left, right) => new Date(right.at).getTime() - new Date(left.at).getTime()),
    [history]
  );

  const filteredHistoryLines = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    if (!q) return historyLines;
    return historyLines.filter((row) => row.label.toLowerCase().includes(q));
  }, [historyLines, historyQuery]);

  const collectionLines = useMemo(
    () =>
      [...collections].sort(
        (left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime()
      ),
    [collections]
  );

  if (!ctx) return null;

  const {
    tabs,
    activeId,
    hydrating,
    activateTab,
    closeTab,
    openHistoryEntry,
    openBulkHistory,
    removeFromHistory,
    removeCollection,
    addToBulkCollection,
    renameBulkCollection,
    error,
    busy,
    busyKind,
    pendingLookupValue,
  } = ctx;

  const activeTab = tabs.find((tab) => tab.id === activeId);

  return (
    <div className="relative flex min-h-0 flex-1">
      <AgentLookupResearchBridge />
      <LookupCommandPalette />
      <Suspense fallback={null}>
        <LookupWelcomePanel />
      </Suspense>
      {historyOpen ? (
          <aside className="flex h-full min-h-0 w-56 shrink-0 flex-col overflow-hidden border-r border-foreground/10 p-3">
            <HistorySidebarHeader />
            {showFeedLibrary ? (
              <HistoryFeedLibraryPanel />
            ) : showSkills ? (
              <HistorySkillsPanel />
            ) : (
              <>
            {historyLines.length > 6 && (
              <div className="relative mb-2 shrink-0">
                <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-foreground/65" />
                <input
                  value={historyQuery}
                  onChange={(e) => setHistoryQuery(e.target.value)}
                  placeholder="Filter history…"
                  aria-label="Filter history"
                  className="w-full rounded-md bg-foreground/[0.04] py-1.5 pl-7 pr-6 text-[12px] text-foreground outline-none placeholder:text-foreground/65 focus:bg-foreground/[0.06]"
                />
                {historyQuery && (
                  <button
                    type="button"
                    onClick={() => setHistoryQuery("")}
                    aria-label="Clear filter"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-foreground/65 hover:text-foreground"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            )}
            <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto">
              {filteredHistoryLines.length === 0 && historyQuery && (
                <li className="px-2 py-1.5 text-[12px] text-foreground/65">
                  No history matches “{historyQuery}”.
                </li>
              )}
              {filteredHistoryLines.map((row) => {
                const isOpen =
                  row.kind === "cve"
                    ? tabs.some((tab) => tab.kind === "cve" && tab.sessionId === row.id)
                    : row.kind === "malware"
                      ? tabs.some((tab) => tab.kind === "malware" && tab.sessionId === row.id)
                      : tabs.some((tab) => tab.kind === "lookup" && tab.sessionId === row.id);
                const RowIcon =
                  row.kind === "cve" ? ShieldAlert : row.kind === "malware" ? Bug : Search;

                return (
                  <li key={`${row.kind}:${row.id}`} className="group flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void openHistoryEntry(row.entry)}
                      className={cn(
                        "min-w-0 flex-1 rounded-md px-2 py-1.5 text-left text-[12px] hover:bg-foreground/[0.06]",
                        isOpen ? "text-foreground" : "text-foreground/75"
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <RowIcon className="h-3 w-3 shrink-0 opacity-60" />
                        <span className="min-w-0 truncate font-mono">{row.label}</span>
                      </span>
                      {row.kind === "indicator" && row.verdictChip && (
                        <span className="mt-0.5 block font-mono text-[11px] tabular-nums text-foreground/50">
                          {Math.round(row.verdictChip.score)}
                          <span className="ml-1.5 uppercase tracking-wider">
                            {row.verdictChip.severity === "benign"
                              ? "Benign"
                              : row.verdictChip.severity === "unknown"
                                ? "—"
                                : row.verdictChip.severity}
                          </span>
                        </span>
                      )}
                      {row.kind === "cve" && (
                        <span className="mt-0.5 block text-[11px] uppercase tracking-wider text-foreground/50">
                          CVE
                        </span>
                      )}
                      {row.kind === "malware" && (
                        <span className="mt-0.5 block text-[11px] uppercase tracking-wider text-foreground/50">
                          Malware
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeFromHistory(row.entry)}
                      aria-label={`Remove ${row.label} from history`}
                      title="Remove from history"
                      className="shrink-0 rounded-md p-1 text-foreground/65 opacity-0 hover:bg-foreground/[0.06] hover:text-red-700 dark:text-red-300/80 group-hover:opacity-100"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </li>
                );
              })}
              {historyLines.length === 0 && (
                <li className="px-2 py-1.5 text-[12px] text-foreground/65">
                  {ctx.historyError ? (
                    <span className="text-red-700 dark:text-red-300/80">Couldn't load history.</span>
                  ) : (
                    "No lookups yet."
                  )}
                </li>
              )}
            </ul>

            <div className="my-3 shrink-0 border-t border-white/[0.06]" />

            <button
              type="button"
              onClick={toggleCollections}
              aria-expanded={!collectionsCollapsed}
              className="mb-2 flex shrink-0 items-center gap-1.5 text-[11px] uppercase tracking-[0.14em] text-foreground/50 transition-colors hover:text-foreground/75"
            >
              <ChevronDown
                className={cn(
                  "h-3 w-3 transition-transform duration-150",
                  collectionsCollapsed && "-rotate-90"
                )}
              />
              Collections
            </button>
            {!collectionsCollapsed && (
            <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto">
              {collectionLines.map((row) => {
                const isOpen = tabs.some((tab) => tab.kind === "bulk" && tab.id === row.id);

                return (
                  <li key={row.id} className="group flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openBulkHistory(row.id)}
                      className={cn(
                        "min-w-0 flex-1 rounded-md px-2 py-1.5 text-left text-[12px] hover:bg-foreground/[0.06]",
                        isOpen ? "text-foreground" : "text-foreground/75"
                      )}
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <ListChecks className="h-3 w-3 shrink-0 opacity-60" />
                        <span className="truncate">{row.title}</span>
                      </span>
                      <span className="mt-0.5 block text-[11px] text-foreground/50">
                        {row.results.length} indicators
                        {row.failed > 0 ? ` · ${row.failed} failed` : ""}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeCollection(row.id)}
                      aria-label={`Remove ${row.title} from collections`}
                      title="Remove from collections"
                      className="shrink-0 rounded-md p-1 text-foreground/65 opacity-0 hover:bg-foreground/[0.06] hover:text-red-700 dark:text-red-300/80 group-hover:opacity-100"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </li>
                );
              })}
              {collectionLines.length === 0 && (
                <li className="px-2 py-1.5 text-[12px] text-foreground/55">
                  Bulk lookups you run are saved here.
                </li>
              )}
            </ul>
            )}
              </>
            )}
          </aside>
        ) : null}

        <div className="relative isolate flex min-h-0 min-w-0 flex-1 flex-col">
          <BrandAmbientWash />
          {error && (
            <div className="shrink-0 px-4 pt-4 md:px-6">
              <p className="msg-error-box text-[13px]">
                {error}
              </p>
            </div>
          )}

          {tabs.length > 0 && (
            <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-white/[0.06] px-4 md:px-6">
              {tabs.map((tab) => {
                const Icon = TAB_ICONS[tab.kind];
                const active = tab.id === activeId;
                return (
                  <div
                    key={tab.id}
                    className={cn(
                      "group flex shrink-0 items-center gap-1.5 border-b-2 py-2 pl-2 pr-1 text-[13px] transition-colors",
                      active
                        ? "border-foreground text-foreground"
                        : "border-transparent text-foreground/55 hover:text-foreground"
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => activateTab(tab.id)}
                      className="flex min-w-0 items-center gap-1.5"
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0 opacity-70" />
                      <span className="max-w-[12rem] truncate">{tab.title}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => closeTab(tab.id)}
                      aria-label={`Close ${tab.title}`}
                      className="shrink-0 rounded p-0.5 text-foreground/65 opacity-0 hover:bg-foreground/[0.08] hover:text-foreground group-hover:opacity-100"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <div className="relative min-h-0 flex-1 overflow-hidden">
            {busy && (
              <div
                className="pointer-events-none absolute inset-x-0 top-0 z-20 h-px overflow-hidden"
                aria-hidden
              >
                <div className="h-full w-1/3 animate-[lookup-progress_1.1s_ease-in-out_infinite] bg-primary/50" />
              </div>
            )}
            {!activeId && hydrating && (
              <div className="absolute inset-0 overflow-y-auto p-4 md:p-6">
                <LookupDetailSkeleton />
              </div>
            )}
            {!activeId && !hydrating && busy && (
              <div className="absolute inset-0 overflow-y-auto p-4 md:p-6">
                {busyKind === "bulk" ? (
                  <LookupBulkSkeleton />
                ) : (
                  <LookupDetailSkeleton pendingValue={pendingLookupValue} />
                )}
              </div>
            )}
            {!activeId && !hydrating && !busy && <LookupIdleView />}
            {activeTab && (
              <div
                key={
                  activeTab.kind === "cve"
                    ? `cve-${activeTab.sessionId}`
                    : activeTab.kind === "malware"
                      ? `malware-${activeTab.sessionId ?? activeTab.title}`
                      : activeTab.kind === "lookup"
                        ? `lookup-${activeTab.sessionId}`
                        : activeTab.id
                }
                className={cn(
                  "absolute inset-0",
                  activeTab.kind === "bulk"
                    ? "flex min-h-0 flex-col overflow-hidden"
                    : "overflow-y-auto p-4 md:p-6"
                )}
              >
                {activeTab.kind === "lookup" && <LookupDetail session={activeTab.session} />}
                {activeTab.kind === "cve" && <CveDossierPanel dossier={activeTab.dossier} />}
                {activeTab.kind === "malware" && <MalwareDossierPanel dossier={activeTab.dossier} />}
                {activeTab.kind === "compare" && <IdeCompareResults result={activeTab.result} />}
                {activeTab.kind === "bulk" && (
                  <LookupBulkResults
                    tabId={activeTab.id}
                    title={activeTab.title}
                    customTitle={activeTab.customTitle}
                    results={activeTab.results}
                    onRename={(nextTitle) => renameBulkCollection(activeTab.id, nextTitle)}
                    onAdd={(raw) => addToBulkCollection(activeTab.id, raw)}
                  />
                )}
              </div>
            )}
          </div>
        </div>
    </div>
  );
}
