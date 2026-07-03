"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { Columns2, Globe, ListChecks, Loader2, Search, X } from "lucide-react";
import { LookupDetail } from "@/components/ide/lookup-detail";
import { BrowserTab } from "@/components/ide/browser-tab";
import { IdeCompareResults } from "@/components/ide/ide-compare-results";
import type {
  LookupSessionRecord,
  LookupSessionWithVerdict,
} from "@/lib/ide/lookup-repository";
import {
  ideBulkLookupAction,
  ideCompareAction,
  ideGetSessionAction,
  ideHistoryAction,
  ideLookupAction,
  ideRemoveHistoryAction,
} from "@/lib/ide/actions";
import { IDE_PLAN_LIMITS, normalizeIdePlan } from "@/lib/ide/plans";
import { cn } from "@/lib/utils";

type CompareResult = Awaited<ReturnType<typeof ideCompareAction>>;
type BulkResult = Awaited<ReturnType<typeof ideBulkLookupAction>>["results"][number];
type SearchMode = "lookup" | "compare" | "browse";

type WorkspaceTab =
  | { id: string; kind: "lookup"; sessionId: string; title: string; session: LookupSessionWithVerdict }
  | { id: string; kind: "browser"; title: string; url: string }
  | { id: string; kind: "compare"; title: string; result: CompareResult }
  | { id: string; kind: "bulk"; title: string; results: BulkResult[] };

const TAB_ICONS = {
  lookup: Search,
  browser: Globe,
  compare: Columns2,
  bulk: ListChecks,
} as const;

function hostnameFor(url: string): string {
  const withScheme = /^https?:\/\//i.test(url) ? url : `https://${url}`;
  try {
    return new URL(withScheme).hostname || url;
  } catch {
    return url;
  }
}

const SEARCH_MODES: { id: SearchMode; label: string }[] = [
  { id: "lookup", label: "Lookup" },
  { id: "compare", label: "Compare" },
  { id: "browse", label: "Browse" },
];

export function LookupWorkspace({
  initialSessionId,
  initialMode = "lookup",
}: {
  initialSessionId?: string;
  initialMode?: SearchMode;
}) {
  const { data: authSession } = useSession();
  const bulkAllowed = IDE_PLAN_LIMITS[normalizeIdePlan(authSession?.idePlan)].bulkLookup;

  const [searchMode, setSearchMode] = useState<SearchMode>(initialMode);
  const [query, setQuery] = useState("");
  const [compareLeft, setCompareLeft] = useState("");
  const [compareRight, setCompareRight] = useState("");
  const [browseUrl, setBrowseUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<LookupSessionRecord[]>([]);

  const [tabs, setTabs] = useState<WorkspaceTab[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);

  const tabsRef = useRef<WorkspaceTab[]>([]);
  tabsRef.current = tabs;
  const activeIdRef = useRef<string | null>(null);
  activeIdRef.current = activeId;
  const idRef = useRef(0);
  const newId = () => `tab-${(idRef.current += 1)}`;

  const refreshMeta = useCallback(async () => {
    setHistory(await ideHistoryAction());
  }, []);

  useEffect(() => {
    void refreshMeta();
  }, [refreshMeta]);

  const openLookupTab = useCallback((session: LookupSessionWithVerdict) => {
    const existing = tabsRef.current.find(
      (tab) => tab.kind === "lookup" && tab.sessionId === session.id
    );
    if (existing) {
      setTabs((prev) =>
        prev.map((tab) =>
          tab.id === existing.id
            ? {
                id: existing.id,
                kind: "lookup" as const,
                sessionId: session.id,
                title: session.normalizedValue,
                session,
              }
            : tab
        )
      );
      setActiveId(existing.id);
      return;
    }
    const id = newId();
    setTabs((prev) => [
      ...prev,
      { id, kind: "lookup", sessionId: session.id, title: session.normalizedValue, session },
    ]);
    setActiveId(id);
  }, []);

  const openBrowserTab = useCallback((url: string) => {
    const id = newId();
    setTabs((prev) => [...prev, { id, kind: "browser", title: hostnameFor(url), url }]);
    setActiveId(id);
  }, []);

  function updateTabTitle(id: string, title: string) {
    setTabs((prev) => prev.map((tab) => (tab.id === id ? { ...tab, title } : tab)));
  }

  function closeTab(id: string) {
    const index = tabsRef.current.findIndex((tab) => tab.id === id);
    const next = tabsRef.current.filter((tab) => tab.id !== id);
    if (activeIdRef.current === id) {
      const fallback = next[index] ?? next[index - 1] ?? null;
      setActiveId(fallback ? fallback.id : null);
    }
    setTabs(next);
  }

  useEffect(() => {
    if (!initialSessionId) return;
    void ideGetSessionAction(initialSessionId).then((row) => {
      if (row) openLookupTab(row);
    });
  }, [initialSessionId, openLookupTab]);

  async function openSession(sessionId: string) {
    setBusy(true);
    setError(null);
    try {
      const row = await ideGetSessionAction(sessionId);
      if (row) openLookupTab(row);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function runLookup() {
    const target = query.trim();
    if (!target) return;
    const values = target
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    if (values.length > 1) {
      await runBulkLookup(values);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const record = await ideLookupAction({ value: target });
      openLookupTab(record);
      setQuery("");
      await refreshMeta();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function runBulkLookup(values: string[]) {
    if (!bulkAllowed) {
      setError(
        "Bulk lookup requires the Pro or Max plan — upgrade to look up multiple indicators at once."
      );
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { results } = await ideBulkLookupAction(values);
      const id = newId();
      setTabs((prev) => [
        ...prev,
        { id, kind: "bulk", title: `Bulk (${results.length})`, results },
      ]);
      setActiveId(id);
      setQuery("");
      await refreshMeta();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function runCompare() {
    const left = compareLeft.trim();
    const right = compareRight.trim();
    if (!left || !right) return;
    setBusy(true);
    setError(null);
    try {
      const result = await ideCompareAction({ left, right });
      const id = newId();
      setTabs((prev) => [
        ...prev,
        { id, kind: "compare", title: `${result.left.value} vs ${result.right.value}`, result },
      ]);
      setActiveId(id);
      setCompareLeft("");
      setCompareRight("");
      await refreshMeta();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  function runBrowse() {
    const url = browseUrl.trim();
    if (!url) return;
    setError(null);
    openBrowserTab(url);
    setBrowseUrl("");
  }

  async function removeFromHistory(sessionId: string) {
    setError(null);
    try {
      await ideRemoveHistoryAction(sessionId);
      const tab = tabsRef.current.find((t) => t.kind === "lookup" && t.sessionId === sessionId);
      if (tab) closeTab(tab.id);
      await refreshMeta();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <div className="flex h-full min-h-0">
      <aside className="hidden w-56 shrink-0 flex-col border-r border-white/10 p-3 lg:flex">
        <div className="mb-2 text-[11px] uppercase tracking-[0.14em] text-[#D6D8D8]/50">History</div>
        <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto">
          {history.map((row) => {
            const isOpen = tabs.some(
              (tab) => tab.kind === "lookup" && tab.sessionId === row.id
            );
            return (
              <li key={row.id} className="group flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => void openSession(row.id)}
                  className={cn(
                    "min-w-0 flex-1 truncate rounded-md px-2 py-1.5 text-left text-[12px] hover:bg-white/[0.06]",
                    isOpen ? "text-[#D6D8D8]" : "text-[#D6D8D8]/75"
                  )}
                >
                  {row.normalizedValue}
                </button>
                <button
                  type="button"
                  onClick={() => void removeFromHistory(row.id)}
                  aria-label={`Remove ${row.normalizedValue} from history`}
                  title="Remove from history"
                  className="shrink-0 rounded-md p-1 text-[#D6D8D8]/45 opacity-0 hover:bg-white/[0.06] hover:text-red-300/80 group-hover:opacity-100"
                >
                  <X className="h-3 w-3" />
                </button>
              </li>
            );
          })}
        </ul>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="shrink-0 space-y-4 p-4 pb-3 md:p-6 md:pb-3">
          <div className="flex items-center gap-1">
            {SEARCH_MODES.map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => {
                  setSearchMode(mode.id);
                  setError(null);
                }}
                className={cn(
                  "rounded-md px-3 py-1.5 text-[13px] transition-colors",
                  searchMode === mode.id
                    ? "bg-white/[0.08] text-[#D6D8D8]"
                    : "text-[#D6D8D8]/55 hover:text-[#D6D8D8]"
                )}
              >
                {mode.label}
              </button>
            ))}
          </div>

          {searchMode === "lookup" && (
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void runLookup();
              }}
            >
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#D6D8D8]/45" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={
                    bulkAllowed
                      ? "IP, domain, URL, hash, or email — separate with commas for bulk"
                      : "IP, domain, URL, hash, or email"
                  }
                  className="w-full rounded-lg border border-white/10 bg-card py-2.5 pl-10 pr-3 text-[15px] outline-none focus:border-white/25"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-[#D6D8D8] px-4 text-[14px] font-medium text-[#0F1523] disabled:opacity-60"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Lookup"}
              </button>
            </form>
          )}

          {searchMode === "compare" && (
            <form
              className="grid gap-2 md:grid-cols-[1fr_1fr_auto]"
              onSubmit={(e) => {
                e.preventDefault();
                void runCompare();
              }}
            >
              <input
                value={compareLeft}
                onChange={(e) => setCompareLeft(e.target.value)}
                placeholder="First indicator"
                className="min-w-0 rounded-lg border border-white/10 bg-card px-3 py-2.5 text-[15px] outline-none focus:border-white/25"
                required
              />
              <input
                value={compareRight}
                onChange={(e) => setCompareRight(e.target.value)}
                placeholder="Second indicator"
                className="min-w-0 rounded-lg border border-white/10 bg-card px-3 py-2.5 text-[15px] outline-none focus:border-white/25"
                required
              />
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-[#D6D8D8] px-4 py-2.5 text-[14px] font-medium text-[#0F1523] disabled:opacity-60"
              >
                {busy ? <Loader2 className="mx-auto h-4 w-4 animate-spin" /> : "Compare"}
              </button>
            </form>
          )}

          {searchMode === "browse" && (
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                runBrowse();
              }}
            >
              <div className="relative min-w-0 flex-1">
                <Globe className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#D6D8D8]/45" />
                <input
                  value={browseUrl}
                  onChange={(e) => setBrowseUrl(e.target.value)}
                  placeholder="Open a URL in a research tab (reader view)"
                  spellCheck={false}
                  className="w-full rounded-lg border border-white/10 bg-card py-2.5 pl-10 pr-3 text-[15px] outline-none focus:border-white/25"
                />
              </div>
              <button
                type="submit"
                className="rounded-lg bg-[#D6D8D8] px-4 text-[14px] font-medium text-[#0F1523]"
              >
                Browse
              </button>
            </form>
          )}

          {searchMode === "compare" && (
            <p className="text-[13px] text-[#D6D8D8]/55">
              Side-by-side vendor enrichment. Counts as two lookups against your monthly quota.
            </p>
          )}

          {error && (
            <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[13px] text-red-100/90">
              {error}
            </p>
          )}
        </div>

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
                      ? "border-[#D6D8D8] text-[#D6D8D8]"
                      : "border-transparent text-[#D6D8D8]/55 hover:text-[#D6D8D8]"
                  )}
                >
                  <button
                    type="button"
                    onClick={() => setActiveId(tab.id)}
                    className="flex min-w-0 items-center gap-1.5"
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0 opacity-70" />
                    <span className="max-w-[12rem] truncate">{tab.title}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => closeTab(tab.id)}
                    aria-label={`Close ${tab.title}`}
                    className="shrink-0 rounded p-0.5 text-[#D6D8D8]/40 opacity-0 hover:bg-white/[0.08] hover:text-[#D6D8D8] group-hover:opacity-100"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <div className="relative min-h-0 flex-1">
          {tabs.length === 0 && (
            <div className="flex h-full min-h-[16rem] items-center justify-center p-8 text-center text-[15px] text-[#D6D8D8]/55">
              {searchMode === "browse"
                ? "Open a URL to research it in reader view, alongside your lookups."
                : searchMode === "compare"
                  ? "Enter two indicators to compare vendor findings side by side."
                  : "Enter an indicator to query all configured vendors. Full enrichment on every plan."}
            </div>
          )}

          {tabs.map((tab) => {
            const active = tab.id === activeId;
            return (
              <div
                key={tab.id}
                className={cn(
                  "absolute inset-0",
                  tab.kind === "browser" ? "p-4 md:p-6" : "overflow-y-auto p-4 md:p-6",
                  active ? "" : "hidden"
                )}
              >
                {tab.kind === "lookup" && <LookupDetail session={tab.session} />}
                {tab.kind === "browser" && (
                  <BrowserTab
                    initialUrl={tab.url}
                    onTitleChange={(title) => updateTabTitle(tab.id, title)}
                    onOpenInNewTab={openBrowserTab}
                  />
                )}
                {tab.kind === "compare" && <IdeCompareResults result={tab.result} />}
                {tab.kind === "bulk" && (
                  <ul className="divide-y divide-white/[0.06]">
                    {tab.results.map((row) => (
                      <li
                        key={`${row.line}-${row.value}`}
                        className="flex items-center justify-between gap-3 py-2.5"
                      >
                        <span className="min-w-0 flex-1 truncate font-mono text-[13px] text-[#D6D8D8]/85">
                          {row.value}
                        </span>
                        {row.sessionId ? (
                          <button
                            type="button"
                            onClick={() => void openSession(row.sessionId as string)}
                            className="shrink-0 rounded-md px-2.5 py-1 text-[12px] text-[#D6D8D8]/80 hover:bg-white/[0.06] hover:text-[#D6D8D8]"
                          >
                            Open
                          </button>
                        ) : (
                          <span className="shrink-0 text-[12px] text-red-200/80">{row.error}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
