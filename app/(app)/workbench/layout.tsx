// Workbench — unified search across indicators, groups, campaigns, events, and more.

"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { looksStructured } from "@/lib/search-query";
import { useStore } from "@/lib/store";
import { savedSearchHref } from "@/lib/saved-searches";
import {
  WORKBENCH_TABS,
  workbenchExampleQueries,
  workbenchSearchPlaceholder,
  workbenchTabHref,
  workbenchTabPath,
} from "@/lib/workbench-tabs";
import { Input } from "@/components/ui/input";
import { CornerDownLeft, Sparkles, X } from "lucide-react";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import {
  WorkbenchQueryProvider,
  useWorkbenchQuery,
} from "@/components/workbench/workbench-query-context";

export default function WorkbenchLayout({ children }: { children: React.ReactNode }) {
  return (
    <WorkbenchQueryProvider>
      <WorkbenchLayoutInner>{children}</WorkbenchLayoutInner>
    </WorkbenchQueryProvider>
  );
}

function WorkbenchLayoutInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { draft, setDraft, clearDraft, applyQuery } = useWorkbenchQuery();
  const structured = looksStructured(draft);
  const savedSearches = useStore((s) => s.savedSearches);
  const tabPath = workbenchTabPath(pathname);
  const examples = workbenchExampleQueries(pathname);

  function submit() {
    const q = draft.trim();
    if (!q) {
      clearDraft();
      return;
    }
    applyQuery(q);
    router.push(workbenchTabHref(tabPath, q));
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="space-y-1.5">
        <div className="flex items-center gap-1.5 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
          <span>Workbench</span>
          <TooltipInfo>
            Search and inspect indicators, indicator groups, campaigns, platform events,
            watchlists, and cases. The query bar filters the active tab as you type.
          </TooltipInfo>
        </div>
        <h1 className="text-[28px] leading-[1.1] font-medium tracking-[-0.02em] text-[#D6D8D8]">
          Search
        </h1>
        <p className="text-[14px] text-[#D6D8D8]/70 max-w-2xl">
          Results filter live on whichever tab you&apos;re viewing — natural language and{" "}
          <code className="font-mono text-[13px]">field:value</code> syntax on Indicators;
          substring search on everything else.
        </p>
      </header>

      <div className="rounded-2xl border border-white/15 bg-card p-3 shadow-sm ring-1 ring-white/[0.04]">
        <div className="relative">
          <Sparkles className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#D6D8D8]/65" />
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                submit();
              }
              if (e.key === "Escape") {
                e.preventDefault();
                clearDraft();
              }
            }}
            placeholder={workbenchSearchPlaceholder(pathname)}
            className={cn(
              "h-14 pl-12 pr-40 text-[15px] bg-transparent border-0 focus-visible:ring-0 focus-visible:ring-offset-0",
              structured && tabPath === "/workbench/indicators" && "font-mono"
            )}
          />
          <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
            {draft && (
              <>
                <button
                  onClick={clearDraft}
                  className="pointer-events-auto rounded-full p-1 text-[#D6D8D8]/65 hover:text-[#D6D8D8]"
                  aria-label="Clear query"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={submit}
                  className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-[#D6D8D8]/30 bg-white/[0.04] px-3 py-1 text-[13px] text-[#D6D8D8] hover:border-[#D6D8D8]/60"
                >
                  Search
                  <CornerDownLeft className="h-3 w-3" />
                </button>
              </>
            )}
            {!draft && (
              <span className="text-[12px] uppercase tracking-widest text-[#D6D8D8]/65">
                filters live as you type
              </span>
            )}
          </div>
        </div>
        {(examples.length > 0 || savedSearches.length > 0) && (
          <div className="flex flex-wrap items-center gap-2 px-3 pt-2 pb-1 text-[12px] text-[#D6D8D8]/65">
            {examples.length > 0 && (
              <>
                <span className="uppercase tracking-widest">Try</span>
                {examples.map((q) => (
                  <button
                    key={q}
                    onClick={() => {
                      applyQuery(q);
                      router.push(workbenchTabHref(tabPath, q));
                    }}
                    className="rounded-full border border-white/10 px-2 py-0.5 text-[12px] text-[#D6D8D8]/70 hover:border-white/25 hover:text-[#D6D8D8]"
                  >
                    {q}
                  </button>
                ))}
              </>
            )}
            {savedSearches.length > 0 && tabPath === "/workbench/indicators" && (
              <>
                <span className="ml-1 uppercase tracking-widest">Saved</span>
                {savedSearches.slice(0, 4).map((s) => (
                  <button
                    key={s.id}
                    onClick={() => router.push(savedSearchHref(s))}
                    className="rounded-full border border-white/10 px-2 py-0.5 text-[12px] text-[#D6D8D8]/70 hover:border-white/25 hover:text-[#D6D8D8]"
                  >
                    {s.name}
                  </button>
                ))}
              </>
            )}
          </div>
        )}
      </div>

      <nav role="tablist" className="flex flex-wrap items-center gap-1 border-b border-white/10 -mb-px">
        {WORKBENCH_TABS.map((t) => {
          const active = pathname === t.href || pathname.startsWith(`${t.href}/`);
          return (
            <Link
              key={t.href}
              href={workbenchTabHref(t.href, draft)}
              role="tab"
              aria-selected={active}
              className={cn(
                "border-b-2 px-3 py-2.5 text-[15px] transition-colors -mb-px",
                active
                  ? "border-[#D6D8D8] text-[#D6D8D8]"
                  : "border-transparent text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
              )}
            >
              {t.label}
            </Link>
          );
        })}
      </nav>

      <div>{children}</div>
    </div>
  );
}
