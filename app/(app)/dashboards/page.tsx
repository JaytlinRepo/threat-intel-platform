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
} from "@/components/dashboard/dashboard-typography";

type DashboardView = "live" | "patterns" | "trends";

const TABS: Array<{ value: DashboardView; label: string; sublabel: string }> = [
  { value: "live", label: "Live activity", sublabel: "Now" },
  { value: "patterns", label: "Patterns", sublabel: "This week" },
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
    <div className="w-full min-w-0 space-y-6">
      <header className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <div className={DASHBOARD_EYEBROW}>Dashboards</div>
            <h1 className="mt-1 text-[24px] font-medium tracking-tight text-[#D6D8D8]">
              {labelFor(view)}
            </h1>
          </div>
        </div>

        <nav
          className="flex flex-wrap items-stretch gap-0.5 border-b border-white/[0.12]"
          aria-label="Dashboard views"
        >
          {TABS.map((tab) => {
            const active = tab.value === view;
            return (
              <button
                key={tab.value}
                onClick={() => setView(tab.value)}
                className={cn(
                  "relative -mb-px flex min-h-[2.75rem] items-baseline gap-2.5 border-b-2 px-4 py-3 transition-colors",
                  active
                    ? "border-[hsl(var(--brand-cyan))] text-[#D6D8D8]"
                    : "border-transparent text-[#D6D8D8]/82 hover:border-white/25 hover:text-[#D6D8D8]"
                )}
                aria-current={active ? "page" : undefined}
              >
                <span className={cn(DASHBOARD_TAB_LABEL, active && "text-[#D6D8D8]")}>
                  {tab.label}
                </span>
                <span
                  className={cn(
                    DASHBOARD_TAB_SUB,
                    active ? "text-[hsl(var(--brand-cyan))]" : "text-[#D6D8D8]/72"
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
      return "What's happening now";
    case "patterns":
      return "Patterns this week";
    case "trends":
      return "Trends + forecast";
  }
}
