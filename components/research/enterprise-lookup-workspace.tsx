"use client";

import { useState } from "react";
import { Check, ChevronDown, History, Rss, BookMarked } from "lucide-react";
import { cn, relativeTime } from "@/lib/utils";
import { useEnterpriseLookup } from "@/components/research/enterprise-lookup-provider";
import { EnterpriseLookupDetail } from "@/components/research/enterprise-lookup-detail";
import {
  HistoryFeedLibraryPanel,
} from "@/components/ide/history-feed-library-menu";
import { HistorySkillsPanel } from "@/components/ide/history-skills-panel";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type SidebarView = "history" | "feed_library" | "skills";

const VIEW_LABEL: Record<SidebarView, string> = {
  history: "History",
  feed_library: "Feed library",
  skills: "Skills",
};

export function EnterpriseLookupWorkspace() {
  const { history, session, busy, error, openSession } = useEnterpriseLookup();
  const [sidebarView, setSidebarView] = useState<SidebarView>("history");

  return (
    <div className="grid min-h-[32rem] gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
      <aside className="flex min-h-[28rem] flex-col rounded-lg border border-foreground/10 bg-foreground/[0.02] p-3">
        <div className="mb-2 flex shrink-0 items-center justify-between gap-2">
          <div className="min-w-0 text-[11px] uppercase tracking-[0.14em] text-foreground/50">
            {VIEW_LABEL[sidebarView]}
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Switch sidebar view"
                title="History, Feed library, or Skills"
                className="inline-flex h-5 w-5 items-center justify-center rounded text-foreground/65 transition-colors hover:bg-foreground/[0.06] hover:text-foreground/80"
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="z-[100] min-w-[10.5rem] border-foreground/10 bg-popover p-1 text-foreground shadow-xl"
            >
              {(
                [
                  { id: "history", icon: History, label: "History" },
                  { id: "feed_library", icon: Rss, label: "Feed library" },
                  { id: "skills", icon: BookMarked, label: "Skills" },
                ] as const
              ).map((option) => (
                <DropdownMenuItem
                  key={option.id}
                  className="cursor-pointer gap-2 text-[12px] focus:bg-foreground/[0.06] dark:bg-black/40 focus:text-foreground"
                  onSelect={() => setSidebarView(option.id)}
                >
                  <option.icon className="h-3.5 w-3.5 opacity-70" />
                  {option.label}
                  {sidebarView === option.id ? (
                    <Check className="ml-auto h-3.5 w-3.5" />
                  ) : null}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {sidebarView === "feed_library" ? (
          <HistoryFeedLibraryPanel />
        ) : sidebarView === "skills" ? (
          <HistorySkillsPanel />
        ) : history.length === 0 ? (
          <p className="text-[13px] text-foreground/55">
            Lookups you run stay here for you only — they are not added to tenant inventory.
          </p>
        ) : (
          <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto">
            {history.map((row) => {
              const active = session?.id === row.id;
              return (
                <li key={row.id} className="group relative">
                  <button
                    type="button"
                    onClick={() => void openSession(row.id)}
                    className={cn(
                      "w-full rounded-md px-2.5 py-2 text-left hover:bg-foreground/[0.04]",
                      active && "bg-foreground/[0.06] dark:bg-black/40"
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-mono text-[12px] text-foreground">
                          {row.normalizedValue}
                        </div>
                        <div className="mt-0.5 text-[11px] text-foreground/50">
                          {row.indicatorType.replace(/_/g, " ")} ·{" "}
                          {relativeTime(row.lastViewedAt)}
                        </div>
                      </div>
                    </div>
                    {row.verdictChip ? (
                      <div className="mt-0.5 font-mono text-[10px] tabular-nums text-foreground/50">
                        {Math.round(row.verdictChip.score)}
                        <span className="ml-1.5 uppercase tracking-wider">
                          {row.verdictChip.severity === "benign"
                            ? "Benign"
                            : row.verdictChip.severity === "unknown"
                              ? "—"
                              : row.verdictChip.severity}
                        </span>
                      </div>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </aside>

      <section className="min-w-0 rounded-lg border border-foreground/10 bg-foreground/[0.02] p-4 md:p-5">
        {error && (
          <p className="mb-4 rounded-md border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-[13px] text-amber-950 dark:text-amber-950 dark:text-amber-100/90">
            {error}
          </p>
        )}
        {busy && !session && (
          <p className="text-[14px] text-foreground/65">Looking up…</p>
        )}
        {!busy && !session && !error && (
          <div className="flex h-full min-h-[16rem] flex-col items-center justify-center px-4 text-center">
            <p className="text-[15px] text-foreground/80">Paste an indicator to research</p>
            <p className="mt-2 max-w-md text-[13px] text-foreground/60">
              Results enrich with your tenant&apos;s configured vendors and stay in personal
              history only. Use History ▾ for Feed library and Skills on this account — never
              shared with freemium Lookup.
            </p>
          </div>
        )}
        {session && <EnterpriseLookupDetail session={session} />}
      </section>
    </div>
  );
}
