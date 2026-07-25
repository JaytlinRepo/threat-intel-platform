"use client";

import { useState } from "react";
import {
  KindMeta,
  LIST_STACK_CLASS,
  SURFACE_CARD_CLASS,
  SeverityScoreMeta,
  listRowClass,
} from "@/components/design-system";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Check, ChevronDown } from "lucide-react";
import { cn, relativeTime } from "@/lib/utils";
import { useEnterpriseLookup } from "@/components/research/enterprise-lookup-provider";
import { EnterpriseLookupDetail } from "@/components/research/enterprise-lookup-detail";
import { HistoryFeedLibraryPanel } from "@/components/ide/history-feed-library-menu";
import { HistorySkillsPanel } from "@/components/ide/history-skills-panel";

type SidebarView = "history" | "feed_library" | "skills";

const SIDEBAR_VIEWS: Array<{ id: SidebarView; label: string }> = [
  { id: "history", label: "History" },
  { id: "feed_library", label: "Feeds" },
  { id: "skills", label: "Skills" },
];

export function EnterpriseLookupWorkspace() {
  const { history, session, busy, error, openSession } = useEnterpriseLookup();
  const [sidebarView, setSidebarView] = useState<SidebarView>("history");
  const activeLabel =
    SIDEBAR_VIEWS.find((view) => view.id === sidebarView)?.label ?? "History";

  return (
    <div className="grid gap-3 lg:grid-cols-[220px_minmax(0,1fr)] lg:items-start">
      <aside
        className={cn(
          SURFACE_CARD_CLASS,
          "flex max-h-[min(70vh,36rem)] flex-col p-2.5"
        )}
      >
        <div className="mb-2 shrink-0">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Research sidebar"
                className={cn(
                  "flex w-full items-center justify-between gap-2 rounded-xl border border-foreground/12",
                  "bg-foreground/[0.04] px-3 py-2 text-left text-[12.5px] font-medium text-foreground",
                  "transition-colors hover:border-foreground/20 hover:bg-foreground/[0.06]",
                  "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-foreground/25"
                )}
              >
                <span className="min-w-0 truncate">{activeLabel}</span>
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-foreground/45" aria-hidden />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="start"
              className="w-[var(--radix-dropdown-menu-trigger-width)] min-w-[10rem]"
            >
              {SIDEBAR_VIEWS.map((view) => {
                const active = view.id === sidebarView;
                return (
                  <DropdownMenuItem
                    key={view.id}
                    className={cn(
                      "flex cursor-pointer items-center justify-between gap-2 text-[12.5px]",
                      active && "bg-foreground/[0.06] font-medium"
                    )}
                    onSelect={() => setSidebarView(view.id)}
                  >
                    <span>{view.label}</span>
                    {active ? (
                      <Check className="h-3.5 w-3.5 shrink-0 text-foreground/70" aria-hidden />
                    ) : null}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {sidebarView === "feed_library" ? (
          <HistoryFeedLibraryPanel />
        ) : sidebarView === "skills" ? (
          <HistorySkillsPanel />
        ) : history.length === 0 ? (
          <p className="px-1 text-[12px] leading-relaxed text-foreground/55">
            Lookups stay here for you only — not tenant inventory.
          </p>
        ) : (
          <ul className={LIST_STACK_CLASS}>
            {history.map((row) => {
              const active = session?.id === row.id;
              return (
                <li key={row.id} className="group relative">
                  <button
                    type="button"
                    onClick={() => void openSession(row.id)}
                    className={listRowClass(active)}
                  >
                    <div className="truncate font-mono text-[12px] text-foreground">
                      {row.normalizedValue}
                    </div>
                    <div className="mt-1 flex min-w-0 items-center gap-1.5">
                      <KindMeta>{row.indicatorType.replace(/_/g, " ")}</KindMeta>
                      <span className="truncate text-[10px] text-foreground/45">
                        {relativeTime(row.lastViewedAt)}
                      </span>
                    </div>
                    {row.verdictChip ? (
                      <div className="mt-1">
                        <SeverityScoreMeta
                          score={row.verdictChip.score}
                          severity={row.verdictChip.severity}
                        />
                      </div>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </aside>

      <section className={cn(SURFACE_CARD_CLASS, "min-w-0 p-3 md:p-4")}>
        {error && (
          <p className="mb-3 rounded-md border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-[13px] text-amber-950 dark:text-amber-100/90">
            {error}
          </p>
        )}
        {busy && !session && (
          <p className="text-[14px] text-foreground/65">Looking up…</p>
        )}
        {!busy && !session && !error && (
          <div className="px-1 py-6 md:py-8">
            <p className="text-[14px] text-foreground/80">Paste an indicator above to research.</p>
            <p className="mt-1 max-w-lg text-[13px] text-foreground/60">
              Results use your tenant vendors and stay in personal history.
            </p>
          </div>
        )}
        {session && <EnterpriseLookupDetail session={session} />}
      </section>
    </div>
  );
}
