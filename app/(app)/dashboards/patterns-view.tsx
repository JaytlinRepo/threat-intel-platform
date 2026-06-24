"use client";

// Patterns view — what happened across the indicator surface this week.
// Source performance, IR coverage, bypass causes, indicator volume trends.
// Every section consumes the pure aggregation helpers in lib/dashboard-data.ts
// over the prior seven days. Indicator-first only — team-management content
// (per-analyst rows, workload bars, cases tiles) lives under /profile/team.

import { useMemo } from "react";
import { useStore, useSourcesMap } from "@/lib/store";
import { StatTile, DailyVolumeChart, RankedBarChart, TypeMixChart, StackedDailyChart, dashboardCardClass } from "@/components/dashboard";
import { OutcomeMetricsPanel } from "@/components/dashboard/outcome-metrics";
import { TopScoredIndicators } from "@/components/dashboard/top-scored-indicators";
import { computeOutcomeMetrics } from "@/lib/outcome-metrics";
import { useEntityOverlay } from "@/components/shell/entity-overlay";
import {
  computeWeekOverview,
  computeTopScoredInWindow,
} from "@/lib/week-overview";
import { computeDailyActivityStacks } from "@/lib/dashboard-charts";
import { Eye, Inbox, Target, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { DashboardSectionHeader } from "@/components/dashboard/section-header";
import { DASHBOARD_EYEBROW, DASHBOARD_LEAD } from "@/components/dashboard/dashboard-typography";

const WINDOW_DAYS = 7;
const DAY_MS = 24 * 3600 * 1000;

export function PatternsView() {
  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const events = useStore((s) => s.events);
  const dispositions = useStore((s) => s.dispositions);
  const cases = useStore((s) => s.cases);
  const irs = useStore((s) => s.intelligenceRequirements);
  const groups = useStore((s) => s.threatGroups);

  const outcomeMetrics = useMemo(
    () =>
      computeOutcomeMetrics({
        events,
        dispositions,
        indicators,
        cases,
        windowDays: WINDOW_DAYS,
      }),
    [events, dispositions, indicators, cases]
  );

  const cutoff = Date.now() - WINDOW_DAYS * DAY_MS;

  // ── Weekly indicator overview — describes the indicator population that
  // arrived this week, not workflow events. Replaces the old Submitted /
  // Promoted / Bypassed strip (system-side metrics that didn't belong on an
  // indicator-first dashboard).
  const overview = useMemo(
    () => computeWeekOverview(indicators, groups),
    [indicators, groups]
  );

  const sourcesById = useSourcesMap();
  const topScored = useMemo(
    () => computeTopScoredInWindow(indicators, evidence, sourcesById, 7),
    [indicators, evidence, sourcesById]
  );

  const activityStacks = useMemo(
    () => computeDailyActivityStacks(indicators, WINDOW_DAYS),
    [indicators]
  );

  const { openIndicator } = useEntityOverlay();

  // ── IR coverage — for each active IR, how many indicators matched this week
  const irCoverage = useMemo(() => {
    const activeIRs = irs.filter((ir) => ir.active);
    return activeIRs.map((ir) => {
      const matches = indicators.filter((i) => {
        if (new Date(i.createdAt).getTime() < cutoff) return false;
        const groupAliases = i.threatGroupIds
          .flatMap((id) => groups.find((g) => g.id === id)?.aliases ?? []);
        const haystack = [
          ...i.tags,
          i.activityClass,
          ...i.threatGroupIds,
          ...groupAliases,
        ]
          .join(" ")
          .toLowerCase();
        return haystack.includes(ir.pir.toLowerCase().split(" ")[0]);
      }).length;
      return { ir, matches };
    });
  }, [irs, indicators, groups, cutoff]);

  return (
    <>
    <div className="space-y-8">
      <OutcomeMetricsPanel metrics={outcomeMetrics} />

      {/* 1 — Weekly indicator overview */}
      <section>
        <div className="space-y-1">
          <h2 className={DASHBOARD_EYEBROW}>Indicator overview · this week</h2>
          <p className={`max-w-2xl ${DASHBOARD_LEAD}`}>
            What the indicator population looks like across the last 7 days — new arrivals, what
            you&apos;ve confirmed in your environment, what we&apos;ve been able to attribute or
            tag. Indicator-intrinsic counts, not workflow events.
          </p>
        </div>
        <div className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-3">
          <StatTile
            label="New indicators"
            value={overview.newCount.value}
            icon={Inbox}
            tone="muted"
            series={overview.newCount.series}
            growthIsGood
          />
          <StatTile
            label="Internally observed"
            value={overview.internallyObserved.value}
            icon={Eye}
            tone="internal"
            series={overview.internallyObserved.series}
            growthIsGood
          />
          <StatTile
            label="Attributed to actor"
            value={overview.attributed.value}
            icon={Users}
            tone="muted"
            series={overview.attributed.series}
            growthIsGood
          />
          <StatTile
            label="ATT&CK tagged"
            value={overview.techniqueTagged.value}
            icon={Target}
            tone="muted"
            series={overview.techniqueTagged.series}
            growthIsGood
          />
        </div>
      </section>

      {/* Volume + composition analysis */}
      <section>
        <DashboardSectionHeader
          title="Volume analysis"
          subtitle="Daily arrivals and how activity classes stacked across the week."
        />
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <DailyVolumeChart
            series={overview.newCount.series}
            windowDays={WINDOW_DAYS}
            label="New indicators per day"
          />
          <StackedDailyChart
            data={activityStacks}
            label="Activity class mix per day"
          />
        </div>
      </section>

      {/* Composition charts */}
      <section>
        <DashboardSectionHeader
          title="Composition"
          subtitle="Type mix and prevalent actors, techniques, and tactics in this week's arrivals."
        />
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <TypeMixChart mix={overview.typeMix} windowDays={WINDOW_DAYS} />
          <RankedBarChart
            title="Top threat actors"
            rows={overview.topGroups}
            emptyMessage="No attributed actors in this week's arrivals."
            windowDays={WINDOW_DAYS}
          />
          <RankedBarChart
            title="Top ATT&CK techniques"
            rows={overview.topTechniques}
            emptyMessage="No ATT&CK techniques tagged this week."
            windowDays={WINDOW_DAYS}
          />
          <RankedBarChart
            title="Top ATT&CK tactics"
            rows={overview.topTactics}
            emptyMessage="No tactic tags in this week's arrivals."
            windowDays={WINDOW_DAYS}
          />
          <RankedBarChart
            title="Top activity classes"
            rows={overview.topActivities}
            emptyMessage="No new indicators this week."
            windowDays={WINDOW_DAYS}
          />
        </div>
      </section>

      {/* Standouts this week */}
      <section>
        <DashboardSectionHeader
          title="Standouts this week"
          subtitle="The specific indicators with the strongest evidence — click any row for a quick look."
        />
        <TopScoredIndicators rows={topScored} onSelect={openIndicator} windowDays={7} />
      </section>

      {/* IR coverage */}
      <section>
        <DashboardSectionHeader title="Intelligence requirement coverage" subtitle="Past 7 days · matches per active IR" />
        <div
          className={dashboardCardClass(
            "none",
            "flex max-h-[min(28rem,calc(100vh-18rem))] flex-col"
          )}
        >
          <ul className="min-h-0 flex-1 divide-y divide-white/[0.06] overflow-y-auto">
            {irCoverage.map(({ ir, matches }) => (
              <li key={ir.id} className="flex items-center justify-between px-4 py-3">
                <div className="min-w-0">
                  <div className="text-[14px] text-[#D6D8D8]">{ir.pir}</div>
                  <div className="text-[13px] text-[#D6D8D8]/78 capitalize">
                    {ir.priority} · owner {ir.owner}
                  </div>
                </div>
                <div className="text-right">
                  <div
                    className={cn(
                      "font-mono text-[18px] tabular-nums",
                      matches === 0 ? "text-amber-300" : "text-[#D6D8D8]"
                    )}
                  >
                    {matches}
                  </div>
                  {matches === 0 && (
                    <div className="text-[11px] uppercase tracking-widest text-amber-300/85">
                      Coverage gap
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

    </div>
    </>
  );
}

