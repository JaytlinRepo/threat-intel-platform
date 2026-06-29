// Workbench — unified search across indicators, groups, campaigns, events, and more.

"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/utils";
import {
  APP_AREA_SHELL,
  APP_PAGE_TITLE,
  APP_SUBNAV,
  APP_SUBNAV_TAB,
  DASHBOARD_EYEBROW,
} from "@/components/dashboard/dashboard-typography";
import {
  WORKBENCH_TABS,
  workbenchSearchPlaceholder,
  workbenchTabHref,
  workbenchTabPath,
} from "@/lib/workbench-tabs";
import { Input } from "@/components/ui/input";
import { CornerDownLeft, X } from "lucide-react";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import {
  WorkbenchQueryProvider,
  useWorkbenchQuery,
} from "@/components/workbench/workbench-query-context";
import { WorkbenchSearchUnderstanding } from "@/components/workbench/workbench-search-understanding";
import { AssociationAlertsBanner } from "@/components/workbench/association-alerts-banner";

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
  const [searchFocused, setSearchFocused] = useState(false);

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
    <div className={APP_AREA_SHELL}>
      <header className="space-y-1.5">
        <div className={cn("flex items-center gap-1.5", DASHBOARD_EYEBROW)}>
          <span>Workbench</span>
          <TooltipInfo>
            Search indicators, groups, campaigns, events, and cases. Press Enter to run a query on
            the active tab.
          </TooltipInfo>
        </div>
        <h1 className={APP_PAGE_TITLE}>Search and investigate</h1>
      </header>

      <div className="rounded-2xl border border-white/15 bg-card p-3 shadow-sm ring-1 ring-white/[0.04]">
        <div className="relative">
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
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
            className="h-14 pl-4 pr-40 text-[15px] bg-transparent border-0 focus-visible:ring-0 focus-visible:ring-offset-0"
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
          </div>
        </div>
        <WorkbenchSearchUnderstanding active={searchFocused} />
      </div>

      <nav role="tablist" className={APP_SUBNAV}>
        {WORKBENCH_TABS.map((t) => {
          const active = pathname === t.href || pathname.startsWith(`${t.href}/`);
          return (
            <Link
              key={t.href}
              href={workbenchTabHref(t.href, draft)}
              role="tab"
              aria-selected={active}
              className={cn(
                APP_SUBNAV_TAB,
                active
                  ? "border-[#D6D8D8] text-[#D6D8D8] font-medium"
                  : "border-transparent text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
              )}
            >
              {t.label}
            </Link>
          );
        })}
      </nav>

      <AssociationAlertsBanner />

      <div className="min-w-0">{children}</div>
    </div>
  );
}
