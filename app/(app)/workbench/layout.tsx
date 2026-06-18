// Workbench — unified search across indicators, groups, campaigns, events, and more.

"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  WORKBENCH_TABS,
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
import { WorkbenchSearchUnderstanding } from "@/components/workbench/workbench-search-understanding";
import { AssociationAlertsBanner } from "@/components/workbench/association-alerts-banner";
import { WorkbenchCopilot } from "@/components/workbench/workbench-copilot";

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
  const tabPath = workbenchTabPath(pathname);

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
          Ask the workbench
        </h1>
        <p className="text-[14px] text-[#D6D8D8]/70 max-w-2xl">
          Describe what you want in plain language — Azure refines the filters when configured.
          Every tab shows instant chips, then applies structured filters to the list below.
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
            className="h-14 pl-12 pr-40 text-[15px] bg-transparent border-0 focus-visible:ring-0 focus-visible:ring-offset-0"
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
                plain language
              </span>
            )}
          </div>
        </div>
        <WorkbenchSearchUnderstanding />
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

      <AssociationAlertsBanner />

      <div>{children}</div>

      <WorkbenchCopilot />
    </div>
  );
}
