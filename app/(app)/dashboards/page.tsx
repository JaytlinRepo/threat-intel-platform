"use client";

// Dashboards — indicators-first surface, three information lenses. Switched
// from a header tab strip:
//
//   live      — what's happening right now (top-priority indicators, severity
//               tiles, disposition outcomes)
//   patterns  — this week (source performance, attribution, bypass causes,
//               IR coverage, indicator volume trends)
//   trends    — 30/90 days + forward projection (MoM movement, source ROI,
//               internal/external attribution, forecast)
//
// Default tab is `live`. ?view= is the source of truth so deep links land in
// a specific lens. The pre-restructure aliases (24h, 7d, 30d) keep working.

import { Suspense, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { LiveView } from "./live-view";
import { PatternsView } from "./patterns-view";
import { TrendsView } from "./trends-view";
import { cn } from "@/lib/utils";
import {
  DASHBOARD_EYEBROW,
  DASHBOARD_TAB_LABEL,
  DASHBOARD_TAB_SUB,
  APP_AREA_SHELL,
  APP_PAGE_TITLE,
} from "@/components/dashboard/dashboard-typography";

type DashboardView = "live" | "patterns" | "trends";

const TABS: Array<{ value: DashboardView; label: string; sublabel: string }> = [
  { value: "live", label: "Now", sublabel: "Priority queue" },
  { value: "patterns", label: "This week", sublabel: "7-day patterns" },
  { value: "trends", label: "Trends", sublabel: "30 / 90 days" },
];

// Pre-restructure URL aliases. Keep deep links working without surprising
// anyone with a 404.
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
      <header className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <div className={DASHBOARD_EYEBROW}>Dashboards</div>
            <h1 className={APP_PAGE_TITLE}>{labelFor(view)}</h1>
          </div>
        </div>

        <nav
          className="flex flex-wrap items-stretch gap-0.5"
          aria-label="Dashboard views"
        >
          {TABS.map((tab) => {
            const active = tab.value === view;
            return (
              <button
                key={tab.value}
                onClick={() => setView(tab.value)}
                className={cn(
                  "relative flex min-h-[2.75rem] items-baseline gap-2.5 rounded-lg px-4 py-3 transition-colors",
                  active
                    ? "bg-gradient-to-b from-[hsl(var(--brand-magenta)/0.12)] to-[hsl(var(--brand-cyan)/0.06)] text-foreground ring-1 ring-inset ring-foreground/[0.06]"
                    : "text-foreground/82 hover:bg-foreground/[0.04] hover:text-foreground"
                )}
                aria-current={active ? "page" : undefined}
              >
                <span className={cn(DASHBOARD_TAB_LABEL, active && "text-foreground")}>
                  {tab.label}
                </span>
                <span
                  className={cn(
                    DASHBOARD_TAB_SUB,
                    active ? "text-foreground/70" : "text-foreground/72"
                  )}
                >
                  {tab.sublabel}
                </span>
              </button>
            );
          })}
        </nav>
      </header>

      <div>
        {view === "live" && <LiveView />}
        {view === "patterns" && <PatternsView />}
        {view === "trends" && <TrendsView />}
      </div>
    </div>
  );
}

function labelFor(view: DashboardView): string {
  switch (view) {
    case "live":
      return "Your priority queue";
    case "patterns":
      return "This week on the surface";
    case "trends":
      return "Longer-term movement";
  }
}
