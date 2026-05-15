"use client";

// Dashboards — the §10.1 three-audience destination. One route, three views,
// switched from the header tab strip:
//
//   24h analyst   — the morning surface (triage queue, IR coverage, your-work)
//   7d CTI lead   — operational pulse (per-analyst quality, source perf, workload)
//   30/90d exec   — strategic outcomes (incidents prevented, MTT, MoM, export)
//
// Driven by ?view=24h|7d|30d so deep links from /home and elsewhere land in a
// specific audience. Default is 24h (analyst) to preserve the morning-surface
// behavior the previous /home route had.

import { Suspense, useMemo } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AnalystView } from "./analyst-view";
import { WeeklyView } from "./weekly-view";
import { ExecutiveView } from "./executive-view";
import { cn } from "@/lib/utils";

type DashboardView = "24h" | "7d" | "30d";

const TABS: Array<{ value: DashboardView; label: string; sublabel: string }> = [
  { value: "24h", label: "24-hour", sublabel: "Analyst" },
  { value: "7d", label: "7-day", sublabel: "CTI lead" },
  { value: "30d", label: "30/90-day", sublabel: "Executive" },
];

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
    return raw === "7d" || raw === "30d" || raw === "24h" ? raw : "24h";
  }, [params]);

  function setView(next: DashboardView) {
    const sp = new URLSearchParams(params.toString());
    sp.set("view", next);
    router.replace(`/dashboards?${sp.toString()}`, { scroll: false });
  }

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
              Dashboards
            </div>
            <h1 className="mt-1 text-[24px] font-medium tracking-tight text-[#D6D8D8]">
              {labelFor(view)}
            </h1>
          </div>
        </div>

        {/* Tab strip — the §10.1 "header control" */}
        <nav className="flex flex-wrap items-stretch gap-1 border-b border-white/10">
          {TABS.map((tab) => {
            const active = tab.value === view;
            return (
              <button
                key={tab.value}
                onClick={() => setView(tab.value)}
                className={cn(
                  "relative -mb-px flex items-baseline gap-2 border-b-2 px-4 py-2.5 text-[14px] transition-colors",
                  active
                    ? "border-[#D6D8D8] text-[#D6D8D8]"
                    : "border-transparent text-[#D6D8D8]/70 hover:border-white/20 hover:text-[#D6D8D8]"
                )}
                aria-current={active ? "page" : undefined}
              >
                <span className="font-medium">{tab.label}</span>
                <span className="text-[12px] uppercase tracking-widest text-[#D6D8D8]/55">
                  {tab.sublabel}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Cross-audience nudge — the per-tab views also live as deep links */}
        <div className="text-[12px] text-[#D6D8D8]/55">
          Same data, three audiences. Switch tabs to change the lens.{" "}
          <Link href="/home" className="underline underline-offset-2 hover:text-[#D6D8D8]/80">
            /home
          </Link>{" "}
          deep-links to the 24-hour view.
        </div>
      </header>

      <div>
        {view === "24h" && <AnalystView />}
        {view === "7d" && <WeeklyView />}
        {view === "30d" && <ExecutiveView />}
      </div>
    </div>
  );
}

function labelFor(view: DashboardView): string {
  switch (view) {
    case "24h":
      return "What's happening now";
    case "7d":
      return "This week, on the team";
    case "30d":
      return "Outcomes over time";
  }
}
