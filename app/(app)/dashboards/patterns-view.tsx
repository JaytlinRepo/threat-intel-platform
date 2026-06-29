"use client";

// Patterns view — what happened across the indicator surface this week.

import { useMemo } from "react";
import { useStore, useSourcesMap } from "@/lib/store";
import { StatTile, DailyVolumeChart, RankedBarChart, TypeMixChart, StackedDailyChart, dashboardCardClass } from "@/components/dashboard";
import { DashboardCollapsibleSection } from "@/components/dashboard/dashboard-collapsible-section";
import { OutcomeMetricsPanel } from "@/components/dashboard/outcome-metrics";
import { TopScoredIndicators } from "@/components/dashboard/top-scored-indicators";
import { computeOutcomeMetrics } from "@/lib/outcome-metrics";
import { useEntityOverlay } from "@/components/shell/entity-overlay";
import { computeWeekOverview, computeTopScoredInWindow } from "@/lib/week-overview";
import { computeIRMatches } from "@/lib/ir-match";
import { computeDailyActivityStacks } from "@/lib/dashboard-charts";
import { Eye, Inbox, Target, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { DashboardSectionHeader } from "@/components/dashboard/section-header";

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

  const irCoverage = useMemo(() => {
    const activeIRs = irs.filter((ir) => ir.active);
    return activeIRs.map((ir) => {
      const matches = indicators.filter((i) => {
        if (new Date(i.createdAt).getTime() < cutoff) return false;
        return computeIRMatches(i, [ir], groups).includes(ir.id);
      }).length;
      return { ir, matches };
    });
  }, [irs, indicators, groups, cutoff]);

  return (
    <div className="space-y-8">
      <section>
        <DashboardSectionHeader
          title="This week at a glance"
          subtitle="New arrivals, internal sightings, attribution, and technique tags across the last 7 days."
        />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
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

      <section>
        <DashboardSectionHeader
          title="Volume & mix"
          subtitle="Daily arrivals, activity classes, type mix, and the actors and techniques that dominated."
        />
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <DailyVolumeChart
            series={overview.newCount.series}
            windowDays={WINDOW_DAYS}
            label="New indicators per day"
          />
          <StackedDailyChart data={activityStacks} label="Activity class mix per day" />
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
        </div>
      </section>

      <section className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <div>
          <DashboardSectionHeader
            title="Standouts"
            subtitle="Highest-scoring indicators this week — click any row for a quick look."
          />
          <TopScoredIndicators rows={topScored} onSelect={openIndicator} windowDays={7} />
        </div>
        <div>
          <DashboardSectionHeader
            title="Requirement coverage"
            subtitle="Matches per active intelligence requirement in the last 7 days."
          />
          <div
            className={dashboardCardClass(
              "none",
              "flex max-h-[min(28rem,calc(100vh-18rem))] flex-col"
            )}
          >
            <ul className="min-h-0 flex-1 divide-y divide-white/[0.06] overflow-y-auto">
              {irCoverage.map(({ ir, matches }) => (
                <li key={ir.id} className="flex items-center justify-between px-5 py-3">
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
        </div>
      </section>

      <DashboardCollapsibleSection
        title="Decision outcomes"
        subtitle="Risks caught, noise suppressed, and analyst time saved — platform delivery metrics."
        defaultCollapsed
      >
        <OutcomeMetricsPanel metrics={outcomeMetrics} showHeader={false} />
      </DashboardCollapsibleSection>
    </div>
  );
}
