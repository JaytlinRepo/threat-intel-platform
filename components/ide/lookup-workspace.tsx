"use client";

import { Columns2, ListChecks, Loader2, Search, X } from "lucide-react";
import { LookupDetail } from "@/components/ide/lookup-detail";
import { IdeCompareResults } from "@/components/ide/ide-compare-results";
import { LookupIdleView } from "@/components/ide/lookup-idle-view";
import { useIdeLookup } from "@/components/ide/ide-lookup-context";
import { cn } from "@/lib/utils";

const TAB_ICONS = {
  lookup: Search,
  compare: Columns2,
  bulk: ListChecks,
} as const;

export function LookupWorkspace() {
  const ctx = useIdeLookup();
  if (!ctx) return null;

  const {
    history,
    tabs,
    activeId,
    hydrating,
    activateTab,
    closeTab,
    openSession,
    removeFromHistory,
    error,
  } = ctx;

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
                  <span className="block truncate">{row.normalizedValue}</span>
                  {row.verdictChip && (
                    <span className="mt-0.5 block font-mono text-[10px] tabular-nums text-[#D6D8D8]/50">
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
          {history.length === 0 && (
            <li className="px-2 py-1.5 text-[12px] text-[#D6D8D8]/45">No lookups yet.</li>
          )}
        </ul>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {error && (
          <div className="shrink-0 px-4 pt-4 md:px-6">
            <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[13px] text-red-100/90">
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
                      ? "border-[#D6D8D8] text-[#D6D8D8]"
                      : "border-transparent text-[#D6D8D8]/55 hover:text-[#D6D8D8]"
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
          {!activeId && hydrating && (
            <div className="absolute inset-0 flex items-center justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-[#D6D8D8]/45" />
            </div>
          )}
          {!activeId && !hydrating && <LookupIdleView />}
          {activeId &&
            tabs.map((tab) => {
              const active = tab.id === activeId;
              return (
                <div
                  key={tab.id}
                  className={cn(
                    "absolute inset-0 overflow-y-auto p-4 md:p-6",
                    active ? "" : "hidden"
                  )}
                >
                  {tab.kind === "lookup" && <LookupDetail session={tab.session} />}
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
