"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  Bug,
  ChevronDown,
  Columns2,
  Crosshair,
  ListChecks,
  Search,
  ShieldAlert,
  X,
} from "lucide-react";
import { BrandAmbientWash } from "@/components/design-system/brand-surface";
import {
  KindMeta,
  LIST_EMPTY_CLASS,
  LIST_ROW_REMOVE_CLASS,
  LIST_STACK_CLASS,
  SEARCH_FIELD_CLEAR_CLASS,
  SEARCH_FIELD_ICON_COMPACT_CLASS,
  SEARCH_FIELD_INPUT_COMPACT_CLASS,
  SEARCH_FIELD_SHELL_COMPACT_CLASS,
  SESSION_TAB_STRIP_CLASS,
  SURFACE_DIVIDER_CLASS,
  SURFACE_RAIL_CLASS,
  SeverityScoreMeta,
  listRowClass,
  sessionTabItemClass,
} from "@/components/design-system";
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
const ThreatActorDossierPanel = dynamic(
  () =>
    import("@/components/ide/threat-actor-dossier-panel").then((m) => m.ThreatActorDossierPanel),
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
import { LookupShortcutsOverlay } from "@/components/ide/lookup-shortcuts-overlay";
import { ideHistoryEntryLabel } from "@/lib/ide/history-entry";
import {
  LOOKUP_NAV_EVENT,
  LOOKUP_SHORTCUTS_EVENT,
  useLookupHotkeys,
} from "@/lib/ide/lookup-hotkeys";
import { cn, relativeTime } from "@/lib/utils";

const TAB_ICONS = {
  lookup: Search,
  compare: Columns2,
  bulk: ListChecks,
  cve: ShieldAlert,
  malware: Bug,
  actor: Crosshair,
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
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  // Frozen j/k walk order. History re-sorts by lastViewedAt each time you open
  // an entry, so we pin a stable id sequence and only rebuild it when the set
  // of indicators actually changes (a new lookup, or one removed).
  const navOrderRef = useRef<string[]>([]);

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

  // Keyboard triage loop: j/k step through the indicator history without
  // reaching for the mouse; ? toggles the shortcuts cheatsheet.
  useEffect(() => {
    function onNav(event: Event) {
      const dir = (event as CustomEvent<{ dir: number }>).detail?.dir;
      if (dir !== 1 && dir !== -1) return;
      if (!ctx) return;
      const rows = filteredHistoryLines.filter((row) => row.kind === "indicator");
      if (rows.length === 0) return;
      const rowById = new Map(rows.map((row) => [row.id, row]));
      const active = ctx.tabs.find((tab) => tab.id === ctx.activeId);
      const activeSessionId = active?.kind === "lookup" ? active.sessionId : undefined;

      // Reuse the pinned order while the indicator set is unchanged; rebuild
      // (from the current, freshly-sorted view) when membership shifts.
      const pinned = navOrderRef.current;
      const membershipStable =
        pinned.length === rows.length && pinned.every((id) => rowById.has(id));
      const order = membershipStable ? pinned : rows.map((row) => row.id);
      navOrderRef.current = order;

      const currentIndex = activeSessionId ? order.indexOf(activeSessionId) : -1;
      // From no active indicator, j starts at the top and k at the bottom.
      const nextIndex =
        currentIndex === -1
          ? dir === 1
            ? 0
            : order.length - 1
          : Math.min(Math.max(currentIndex + dir, 0), order.length - 1);
      const target = rowById.get(order[nextIndex]);
      if (target && target.id !== activeSessionId) {
        ctx.openHistoryEntry(target.entry);
      }
    }
    function onShortcuts() {
      setShortcutsOpen((prev) => !prev);
    }
    window.addEventListener(LOOKUP_NAV_EVENT, onNav);
    window.addEventListener(LOOKUP_SHORTCUTS_EVENT, onShortcuts);
    return () => {
      window.removeEventListener(LOOKUP_NAV_EVENT, onNav);
      window.removeEventListener(LOOKUP_SHORTCUTS_EVENT, onShortcuts);
    };
  }, [ctx, filteredHistoryLines]);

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
      <LookupCommandPalette />
      <LookupShortcutsOverlay open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <Suspense fallback={null}>
        <LookupWelcomePanel />
      </Suspense>
      {historyOpen ? (
          <aside className={cn(SURFACE_RAIL_CLASS, "w-[16.5rem] px-3 py-3.5")}>
            <HistorySidebarHeader />
            {showFeedLibrary ? (
              <HistoryFeedLibraryPanel />
            ) : showSkills ? (
              <HistorySkillsPanel />
            ) : (
              <>
            {historyLines.length > 0 && (
              <div className={cn(SEARCH_FIELD_SHELL_COMPACT_CLASS, "relative mb-3 shrink-0")}>
                <Search className={SEARCH_FIELD_ICON_COMPACT_CLASS} aria-hidden />
                <input
                  value={historyQuery}
                  onChange={(e) => setHistoryQuery(e.target.value)}
                  placeholder="Filter history…"
                  aria-label="Filter history"
                  className={SEARCH_FIELD_INPUT_COMPACT_CLASS}
                />
                {historyQuery && (
                  <button
                    type="button"
                    onClick={() => setHistoryQuery("")}
                    aria-label="Clear filter"
                    className={SEARCH_FIELD_CLEAR_CLASS}
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            )}
            <ul className={LIST_STACK_CLASS}>
              {filteredHistoryLines.length === 0 && historyQuery && (
                <li className="px-2 py-2 text-[12px] leading-snug text-foreground/60">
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
                const severity =
                  row.kind === "indicator" ? row.verdictChip?.severity : undefined;

                return (
                  <li key={`${row.kind}:${row.id}`} className="group relative flex items-stretch gap-0.5">
                    <button
                      type="button"
                      onClick={() => void openHistoryEntry(row.entry)}
                      className={listRowClass(isOpen)}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <RowIcon
                          className={cn(
                            "h-3.5 w-3.5 shrink-0",
                            isOpen ? "text-foreground/65" : "text-foreground/45"
                          )}
                        />
                        <span className="min-w-0 truncate font-mono text-[12.5px] tracking-tight text-foreground">
                          {row.label}
                        </span>
                      </span>
                      <span className="mt-1 flex min-w-0 items-center gap-1.5 pl-[22px]">
                        {row.kind === "indicator" && row.verdictChip ? (
                          <SeverityScoreMeta
                            score={row.verdictChip.score}
                            severity={severity ?? "unknown"}
                          />
                        ) : row.kind === "cve" ? (
                          <KindMeta>CVE</KindMeta>
                        ) : row.kind === "malware" ? (
                          <KindMeta>Malware</KindMeta>
                        ) : null}
                        <span className="truncate text-[11px] text-foreground/50">
                          {relativeTime(row.at)}
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeFromHistory(row.entry)}
                      aria-label={`Remove ${row.label} from history`}
                      title="Remove from history"
                      className={LIST_ROW_REMOVE_CLASS}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </li>
                );
              })}
              {historyLines.length === 0 && (
                <li className={LIST_EMPTY_CLASS}>
                  {ctx.historyError ? (
                    <span className="text-red-700 dark:text-red-300/85">Couldn't load history.</span>
                  ) : (
                    "Lookups you run stay here."
                  )}
                </li>
              )}
            </ul>

            <div className={cn(SURFACE_DIVIDER_CLASS, "my-3")} />

            <button
              type="button"
              onClick={toggleCollections}
              aria-expanded={!collectionsCollapsed}
              className="mb-2 flex w-full shrink-0 items-center gap-1.5 rounded-lg border border-foreground/[0.08] bg-foreground/[0.03] px-2.5 py-1.5 text-[11px] font-medium uppercase tracking-[0.14em] text-foreground/55 transition-colors hover:border-foreground/15 hover:bg-foreground/[0.05] hover:text-foreground/75"
            >
              <ChevronDown
                className={cn(
                  "h-3 w-3 transition-transform duration-150",
                  collectionsCollapsed && "-rotate-90"
                )}
              />
              Collections
              {collectionLines.length > 0 ? (
                <span className="ml-auto font-mono text-[11px] font-normal tabular-nums text-foreground/40">
                  {collectionLines.length}
                </span>
              ) : null}
            </button>
            {!collectionsCollapsed && (
            <ul className={LIST_STACK_CLASS}>
              {collectionLines.map((row) => {
                const isOpen = tabs.some((tab) => tab.kind === "bulk" && tab.id === row.id);

                return (
                  <li key={row.id} className="group relative flex items-stretch gap-0.5">
                    <button
                      type="button"
                      onClick={() => openBulkHistory(row.id)}
                      className={listRowClass(isOpen)}
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <ListChecks
                          className={cn(
                            "h-3 w-3 shrink-0",
                            isOpen ? "text-foreground/55" : "text-foreground/40"
                          )}
                        />
                        <span className="truncate text-[12px]">{row.title}</span>
                      </span>
                      <span className="mt-1 block pl-[18px] text-[10px] text-foreground/45">
                        {row.results.length} indicators
                        {row.failed > 0 ? ` · ${row.failed} failed` : ""}
                        <span className="text-foreground/35"> · {relativeTime(row.createdAt)}</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeCollection(row.id)}
                      aria-label={`Remove ${row.title} from collections`}
                      title="Remove from collections"
                      className={LIST_ROW_REMOVE_CLASS}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </li>
                );
              })}
              {collectionLines.length === 0 && (
                <li className="px-2 py-1.5 text-[12px] leading-snug text-foreground/50">
                  Bulk lists stay in this tab until you close it.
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
            <div className={SESSION_TAB_STRIP_CLASS}>
              {tabs.map((tab) => {
                const Icon = TAB_ICONS[tab.kind];
                const active = tab.id === activeId;
                return (
                  <div key={tab.id} className={sessionTabItemClass(active)}>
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
                      : activeTab.kind === "actor"
                        ? `actor-${activeTab.title}`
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
                {activeTab.kind === "actor" && (
                  <ThreatActorDossierPanel dossier={activeTab.dossier} />
                )}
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
