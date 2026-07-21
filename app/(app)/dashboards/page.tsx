"use client";

// Dashboards — indicators-first surface, three information lenses.
// Default tab is `live`. ?view= is the source of truth so deep links land in
// a specific lens. The pre-restructure aliases (24h, 7d, 30d) keep working.

import { Suspense, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { LiveView } from "./live-view";
import { PatternsView } from "./patterns-view";
import { TrendsView } from "./trends-view";
import { cn } from "@/lib/utils";
import {
  APP_AREA_SHELL,
  APP_AREA_TITLE,
  APP_SUBNAV,
  APP_SUBNAV_TAB,
  APP_SUBNAV_TAB_ACTIVE,
  APP_SUBNAV_TAB_IDLE,
  DASHBOARD_TAB_LABEL,
  DASHBOARD_TAB_SUB,
} from "@/components/dashboard/dashboard-typography";
import { TooltipInfo } from "@/components/ui/tooltip-info";

type DashboardView = "live" | "patterns" | "trends";

const TABS: Array<{ value: DashboardView; label: string; sublabel: string }> = [
  { value: "live", label: "Now", sublabel: "Priority queue" },
  { value: "patterns", label: "This week", sublabel: "7-day patterns" },
  { value: "trends", label: "Trends", sublabel: "30 / 90 days" },
];

const ALIASES: Record<string, DashboardView> = {
  "24h": "live",
  "7d": "patterns",
  "30d": "trends",
};

export default function DashboardsPage() {
  return (
    <Suspense fallback={null}>
      <DashboardsBody />
    </Suspense>
  );
}

function DashboardsBody() {
  const params = useSearchParams();
  const router = useRouter();
  const view = useMemo<DashboardView>(() => {
    const raw = params.get("view");
    if (raw === "live" || raw === "patterns" || raw === "trends") return raw;
    if (raw && ALIASES[raw]) return ALIASES[raw];
    return "live";
  }, [params]);

  function setView(next: DashboardView) {
    const sp = new URLSearchParams(params.toString());
    sp.set("view", next);
    router.replace(`/dashboards?${sp.toString()}`, { scroll: false });
  }

  return (
    <div className={APP_AREA_SHELL}>
      <div className="flex items-center gap-2">
        <h1 className={APP_AREA_TITLE}>Dashboards</h1>
        <TooltipInfo>
          Three lenses on the same indicator surface: Now (priority queue), This week (7-day
          patterns), and Trends (30/90-day movement with forecast).
        </TooltipInfo>
      </div>

      <nav className={APP_SUBNAV} aria-label="Dashboard views">
        {TABS.map((tab) => {
          const active = tab.value === view;
          return (
            <button
              key={tab.value}
              onClick={() => setView(tab.value)}
              className={cn(
                APP_SUBNAV_TAB,
                "items-baseline gap-2",
                active ? APP_SUBNAV_TAB_ACTIVE : APP_SUBNAV_TAB_IDLE
              )}
              aria-current={active ? "page" : undefined}
            >
              <span className={cn(DASHBOARD_TAB_LABEL, active && "text-foreground")}>
                {tab.label}
              </span>
              <span className={cn(DASHBOARD_TAB_SUB, active && "text-foreground/70")}>
                {tab.sublabel}
              </span>
            </button>
          );
        })}
      </nav>

      <div className="min-w-0">
        {view === "live" && <LiveView />}
        {view === "patterns" && <PatternsView />}
        {view === "trends" && <TrendsView />}
      </div>
    </div>
  );
}
