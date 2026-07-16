"use client";

// Trends view — 30/90-day movement on the indicator surface with forward projection.

import { useMemo, useState } from "react";
import { useStore, useSourcesMap } from "@/lib/store";
import {
  ForecastChart,
  StatTile,
  MultiMetricChart,
  PeriodDeltaChart,
  RankedBarChart,
  TypeMixChart,
  StackedDailyChart,
} from "@/components/dashboard";
import { TopScoredIndicators } from "@/components/dashboard/top-scored-indicators";
import { useEntityOverlay } from "@/components/shell/entity-overlay";
import { ExportMenu } from "@/components/export/export-menu";
import { computeTopScoredInWindow, computeWindowOverview } from "@/lib/week-overview";
import { forecastSeries } from "@/lib/forecast";
import {
  computeDailyActivityStacks,
  metricSnapshotsFromOverview,
  type MetricSeries,
} from "@/lib/dashboard-charts";
import { chartSeriesColor } from "@/components/dashboard/chart-theme";
import type { ExportColumn } from "@/lib/export";
import { cn } from "@/lib/utils";
import { DashboardSectionHeader } from "@/components/dashboard/section-header";

const FORECAST_PROJECT_DAYS = 14;

type Window = 30 | 90;

export function TrendsView() {
  const [windowDays, setWindowDays] = useState<Window>(30);

  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const groups = useStore((s) => s.threatGroups);
  const sourcesById = useSourcesMap();

  const overview = useMemo(
    () => computeWindowOverview(indicators, groups, windowDays),
    [indicators, groups, windowDays]
  );

  const topScored = useMemo(
    () => computeTopScoredInWindow(indicators, evidence, sourcesById, windowDays),
    [indicators, evidence, sourcesById, windowDays]
  );

  const { openIndicator } = useEntityOverlay();

  const indicatorVolumeForecast = useMemo(
    () => forecastSeries(overview.newCount.series, FORECAST_PROJECT_DAYS, { min: 0 }),
    [overview.newCount.series]
  );

  const activityStacks = useMemo(
    () => computeDailyActivityStacks(indicators, windowDays),
    [indicators, windowDays]
  );

  const metricSeries = useMemo<MetricSeries[]>(
    () => [
      {
        id: "new",
        label: "New indicators",
        color: chartSeriesColor(0),
        values: overview.newCount.series,
      },
      {
        id: "internal",
        label: "Internally observed",
        color: chartSeriesColor(1),
        values: overview.internallyObserved.series,
      },
      {
        id: "attributed",
        label: "Attributed to actor",
        color: chartSeriesColor(2),
        values: overview.attributed.series,
      },
      {
        id: "technique",
        label: "ATT&CK tagged",
        color: chartSeriesColor(3),
        values: overview.techniqueTagged.series,
      },
    ],
    [overview]
  );

  const periodSnapshots = useMemo(
    () => metricSnapshotsFromOverview(overview),
    [overview]
  );

  const exportRows = useMemo(() => {
    const rows: Array<{ metric: string; value: string }> = [
      { metric: "Window", value: `${windowDays} days` },
      { metric: "New indicators", value: String(overview.newCount.value) },
      { metric: "Internally observed", value: String(overview.internallyObserved.value) },
      { metric: "Attributed to actor", value: String(overview.attributed.value) },
      { metric: "ATT&CK tagged", value: String(overview.techniqueTagged.value) },
    ];
    overview.topGroups.forEach((g, i) =>
      rows.push({ metric: `Top group ${i + 1}`, value: `${g.label} · ${g.count}` })
    );
    overview.topTechniques.forEach((t, i) =>
      rows.push({ metric: `Top technique ${i + 1}`, value: `${t.label} · ${t.count}` })
    );
    return rows;
  }, [windowDays, overview]);

  const exportColumns: ExportColumn<{ metric: string; value: string }>[] = [
    { key: "metric", label: "Metric", value: (r) => r.metric },
    { key: "value", label: "Value", value: (r) => r.value },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-end gap-3">
        <div className="inline-flex rounded-full border border-foreground/12 bg-transparent">
          {[30, 90].map((value) => {
            const active = windowDays === value;
            return (
              <button
                key={value}
                onClick={() => setWindowDays(value as Window)}
                className={cn(
                  "px-3 py-1.5 text-[13px] transition-colors first:rounded-l-full last:rounded-r-full",
                  active
                    ? "bg-[hsl(var(--brand-cyan))]/15 text-foreground font-medium"
                    : "text-foreground/80 hover:text-foreground"
                )}
              >
                {value}d
              </button>
            );
          })}
        </div>
        <ExportMenu
          rows={exportRows}
          columns={exportColumns}
          filenameStem={`trends-${windowDays}d`}
          sheetName="Indicator trends"
          label="Export"
        />
      </div>

      <section>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatTile
            label="New indicators"
            value={overview.newCount.value}
            tone="muted"
            series={overview.newCount.series}
            growthIsGood
            comparison={{ delta: overview.newCount.deltaVsPrior, label: `vs prior ${windowDays}d` }}
          />
          <StatTile
            label="Internally observed"
            value={overview.internallyObserved.value}
            tone="internal"
            series={overview.internallyObserved.series}
            growthIsGood
            comparison={{
              delta: overview.internallyObserved.deltaVsPrior,
              label: `vs prior ${windowDays}d`,
            }}
          />
          <StatTile
            label="Attributed to actor"
            value={overview.attributed.value}
            tone="muted"
            series={overview.attributed.series}
            growthIsGood
            comparison={{ delta: overview.attributed.deltaVsPrior, label: `vs prior ${windowDays}d` }}
          />
          <StatTile
            label="ATT&CK tagged"
            value={overview.techniqueTagged.value}
            tone="muted"
            series={overview.techniqueTagged.series}
            growthIsGood
            comparison={{
              delta: overview.techniqueTagged.deltaVsPrior,
              label: `vs prior ${windowDays}d`,
            }}
          />
        </div>
      </section>

      <section>
        <DashboardSectionHeader
          title="Movement & forecast"
          subtitle={`How signals shifted over ${windowDays} days, plus a ${FORECAST_PROJECT_DAYS}-day volume projection.`}
        />
        <div className="space-y-3">
          <MultiMetricChart
            series={metricSeries}
            windowDays={windowDays}
            label={`Indicator signals · last ${windowDays} days`}
          />
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <PeriodDeltaChart snapshots={periodSnapshots} windowDays={windowDays} />
            <StackedDailyChart
              data={activityStacks}
              label={`Activity class mix · ${windowDays}d`}
              height={windowDays > 30 ? 200 : 180}
            />
          </div>
          <ForecastChart
            forecast={indicatorVolumeForecast}
            label="Indicators per day"
            windowDays={windowDays}
            projectDays={FORECAST_PROJECT_DAYS}
          />
        </div>
      </section>

      <section className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <div>
          <DashboardSectionHeader
            title="Standouts"
            subtitle={`Highest-scoring indicators in the last ${windowDays} days.`}
          />
          <TopScoredIndicators
            rows={topScored}
            onSelect={openIndicator}
            windowDays={windowDays}
          />
        </div>
        <div>
          <DashboardSectionHeader
            title="What dominated"
            subtitle="Type mix and top attributed actors in this window."
          />
          <div className="space-y-3">
            <TypeMixChart
              mix={overview.typeMix}
              title="Indicator type mix"
              windowDays={windowDays}
            />
            <RankedBarChart
              title="Top threat actors"
              rows={overview.topGroups}
              emptyMessage="No attributed actors in this window's arrivals."
              windowDays={windowDays}
            />
          </div>
        </div>
      </section>
    </div>
  );
}
