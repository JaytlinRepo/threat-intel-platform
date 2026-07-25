"use client";

import { useMemo, useState } from "react";
import { DispositionOutcomesChart } from "@/components/dashboard/disposition-outcomes-chart";
import { MultiMetricChart } from "@/components/dashboard/multi-metric-chart";
import { RankedBarChart } from "@/components/dashboard/ranked-bar-chart";
import { StatTile } from "@/components/dashboard/stat-tile";
import { ChartCard } from "@/components/dashboard/chart-interactive";
import { CHART_ACCENT, chartInk } from "@/components/dashboard/chart-theme";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { ExportMenu } from "@/components/export/export-menu";
import { EmptyTab } from "@/components/workbench/indicator-detail-shared";
import {
  buildIndicatorInsightsExportRows,
  formatHourUtcLabel,
  INDICATOR_INSIGHTS_EXPORT_COLUMNS,
  INDICATOR_INSIGHTS_EXPORT_METRIC_LABELS,
  INSIGHTS_WINDOW_DAYS,
  type IndicatorInsightsExportMetric,
  type IndicatorInsightsMetrics,
} from "@/lib/indicator-insights";
import type { MetricSeries } from "@/lib/dashboard-charts";

const OBSERVATION_WINDOWS = [7, 30, 60] as const;
type ObservationWindow = (typeof OBSERVATION_WINDOWS)[number];
type ObservationWindowId = `${ObservationWindow}`;

function sliceSeriesToWindow(
  series: MetricSeries[],
  windowDays: ObservationWindow
): MetricSeries[] {
  return series.map((s) => ({
    ...s,
    values:
      s.values.length <= windowDays
        ? s.values
        : s.values.slice(s.values.length - windowDays),
  }));
}

function SectionHeading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="mb-3">
      <h3 className="text-[15px] font-medium text-foreground">{title}</h3>
      <p className="mt-0.5 text-[13px] text-foreground/70">{subtitle}</p>
    </div>
  );
}

/** Compact 24-hour UTC histogram — chronological hour order for pattern reading. */
function HourOfDayChart({ counts }: { counts: number[] }) {
  const max = Math.max(...counts, 1);
  const chartW = 720;
  const chartH = 140;
  const padL = 8;
  const padR = 8;
  const padT = 12;
  const padB = 28;
  const innerW = chartW - padL - padR;
  const innerH = chartH - padT - padB;
  const slot = innerW / 24;
  const barW = slot * 0.72;

  return (
    <ChartCard label="By hour of day (UTC)">
      <svg
        viewBox={`0 0 ${chartW} ${chartH}`}
        className="block w-full"
        style={{ height: chartH }}
        role="img"
        aria-label="Observations by UTC hour of day"
      >
        {[0, 0.5, 1].map((frac) => {
          const y = padT + innerH * (1 - frac);
          return (
            <line
              key={frac}
              x1={padL}
              x2={chartW - padR}
              y1={y}
              y2={y}
              stroke={chartInk(0.12)}
              strokeWidth={1}
            />
          );
        })}
        {counts.map((count, hour) => {
          const h = (count / max) * innerH;
          const x = padL + hour * slot + (slot - barW) / 2;
          const y = padT + innerH - h;
          return (
            <rect
              key={hour}
              x={x}
              y={y}
              width={barW}
              height={Math.max(h, count > 0 ? 2 : 0)}
              fill={count > 0 ? CHART_ACCENT : chartInk(0.08)}
              rx={1}
            >
              <title>
                {formatHourUtcLabel(hour)} · {count}
              </title>
            </rect>
          );
        })}
        {[0, 6, 12, 18, 23].map((hour) => (
          <text
            key={hour}
            x={padL + hour * slot + slot / 2}
            y={chartH - 8}
            textAnchor="middle"
            fill={chartInk(0.72)}
            fontSize={11}
          >
            {String(hour).padStart(2, "0")}
          </text>
        ))}
      </svg>
    </ChartCard>
  );
}

function ObservationWindowToggle({
  value,
  onChange,
}: {
  value: ObservationWindow;
  onChange: (next: ObservationWindow) => void;
}) {
  return (
    <SegmentedControl
      aria-label="Observation day range"
      value={String(value) as ObservationWindowId}
      onChange={(id) => onChange(Number(id) as ObservationWindow)}
      options={OBSERVATION_WINDOWS.map((days) => ({
        value: String(days) as ObservationWindowId,
        label: `${days}d`,
      }))}
    />
  );
}

function InsightMetricExport({
  insights,
  metric,
  filenameStem,
  observationWindowDays,
}: {
  insights: IndicatorInsightsMetrics;
  metric: Exclude<IndicatorInsightsExportMetric, "all">;
  filenameStem: string;
  observationWindowDays?: number;
}) {
  const rows = useMemo(
    () =>
      buildIndicatorInsightsExportRows(insights, {
        metric,
        observationWindowDays,
      }),
    [insights, metric, observationWindowDays]
  );
  const label = INDICATOR_INSIGHTS_EXPORT_METRIC_LABELS[metric];

  return (
    <ExportMenu
      rows={rows}
      columns={INDICATOR_INSIGHTS_EXPORT_COLUMNS}
      filenameStem={`${filenameStem}-${metric}`}
      sheetName={label}
      label="Export"
    />
  );
}

function ChartExportBar({
  title,
  children,
}: {
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      {title ? (
        <p className="text-[13px] font-medium text-foreground/82">{title}</p>
      ) : (
        <span />
      )}
      {children}
    </div>
  );
}

export function IndicatorDetailInsightsTab({
  insights,
  indicatorValue,
}: {
  insights: IndicatorInsightsMetrics;
  /** Used for export filename stem. */
  indicatorValue?: string;
}) {
  const [observationWindow, setObservationWindow] = useState<ObservationWindow>(
    INSIGHTS_WINDOW_DAYS as ObservationWindow
  );

  const observationSeries = useMemo(
    () => sliceSeriesToWindow(insights.observationSeries, observationWindow),
    [insights.observationSeries, observationWindow]
  );

  const observationsInWindow = useMemo(
    () => (observationSeries[0]?.values ?? []).reduce((sum, n) => sum + n, 0),
    [observationSeries]
  );

  const exportRows = useMemo(
    () => buildIndicatorInsightsExportRows(insights),
    [insights]
  );

  if (!insights.hasSignal) {
    return (
      <EmptyTab message="No observation or evidence signal yet — Insights fills in as telemetry and sources accumulate." />
    );
  }

  const { kpis, windowDays } = insights;
  const stem = `insights-${(indicatorValue ?? "indicator").replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 48)}`;
  const peakHourLabel =
    kpis.peakHourUtc !== null ? formatHourUtcLabel(kpis.peakHourUtc) : "—";

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[16px] font-medium text-foreground">Insights</h2>
          <p className="mt-0.5 text-[13px] text-foreground/70">
            Environment sightings and time-of-action patterns (UTC).
          </p>
        </div>
        <ExportMenu
          rows={exportRows}
          columns={INDICATOR_INSIGHTS_EXPORT_COLUMNS}
          filenameStem={stem}
          sheetName="Indicator insights"
          label="Export all"
        />
      </div>

      <section>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <SectionHeading
            title="Current snapshot"
            subtitle={
              kpis.actionTimestampCount > 0
                ? `Peak ${peakHourLabel}${
                    kpis.peakWeekdayLabel ? ` · ${kpis.peakWeekdayLabel}` : ""
                  } · ${kpis.actionTimestampCount} timestamps with time-of-action`
                : "Encounter volume and peak hour — score lives in the header."
            }
          />
          <InsightMetricExport insights={insights} metric="kpi" filenameStem={stem} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <StatTile
            label={`Observations (${observationWindow}d)`}
            value={observationsInWindow}
            tone="internal"
            series={observationSeries[0]?.values ?? [0]}
            growthIsGood
          />
          <StatTile
            label="Peak hour (UTC)"
            value={kpis.peakHourUtc ?? 0}
            tone={kpis.peakHourUtc !== null ? "high" : "muted"}
            series={insights.hourOfDayUtc}
          />
        </div>
      </section>

      <section>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="text-[15px] font-medium text-foreground">Environment</h3>
            <p className="mt-0.5 text-[13px] text-foreground/70">
              Sightings and closed-loop dispositions · observation volume for the last{" "}
              {observationWindow} days.
            </p>
          </div>
          <ObservationWindowToggle
            value={observationWindow}
            onChange={setObservationWindow}
          />
        </div>
        <div className="space-y-4">
          <div className="space-y-2">
            <ChartExportBar>
              <InsightMetricExport
                insights={insights}
                metric="observation_volume"
                filenameStem={stem}
                observationWindowDays={observationWindow}
              />
            </ChartExportBar>
            <MultiMetricChart
              series={observationSeries}
              windowDays={observationWindow}
              label={`Observation volume · ${observationWindow}d`}
              height={200}
            />
          </div>
          <div className="space-y-2">
            <ChartExportBar>
              <InsightMetricExport
                insights={insights}
                metric="disposition_daily"
                filenameStem={stem}
              />
            </ChartExportBar>
            <DispositionOutcomesChart
              windowDays={60}
              data={insights.dispositionDaily}
              bypassCauses={[]}
            />
          </div>
          {insights.dispositionTotals.length > 0 && (
            <div className="space-y-2">
              <ChartExportBar>
                <InsightMetricExport
                  insights={insights}
                  metric="disposition_totals"
                  filenameStem={stem}
                />
              </ChartExportBar>
              <RankedBarChart
                title="Disposition outcomes"
                rows={insights.dispositionTotals}
                windowDays={windowDays}
                emptyMessage="No dispositions recorded for this indicator."
              />
            </div>
          )}
        </div>
      </section>

      <section>
        <SectionHeading
          title="Time of action"
          subtitle="When this indicator tends to appear — hour of day and weekday (UTC), from evidence observedAt and disposition encounters."
        />
        {kpis.actionTimestampCount === 0 ? (
          <EmptyTab message="No timed observations yet — patterns appear once evidence or dispositions carry timestamps." />
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              <ChartExportBar>
                <InsightMetricExport
                  insights={insights}
                  metric="hour_of_day_utc"
                  filenameStem={stem}
                />
              </ChartExportBar>
              <HourOfDayChart counts={insights.hourOfDayUtc} />
            </div>
            <div className="space-y-2">
              <ChartExportBar>
                <InsightMetricExport
                  insights={insights}
                  metric="day_of_week_utc"
                  filenameStem={stem}
                />
              </ChartExportBar>
              <RankedBarChart
                title="By day of week (UTC)"
                rows={insights.dayOfWeekRows}
                windowDays={windowDays}
                emptyMessage="No weekday signal yet."
              />
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
