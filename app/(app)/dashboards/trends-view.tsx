"use client";

// Trends view — 30/90-day movement on the indicator surface.
//
// Same shape as Patterns (indicator-first overview + ranked patterns) but
// over a larger window with a forward projection. The old Trends tab was
// SOC-outcome-flavoured (Block rate, MTT-deploy, Incidents prevented,
// Disposition outcomes, Internal-vs-external attribution, MoM Blocks/
// Bypasses) — none of which describe the indicators themselves. The
// indicators-first design rule says dashboards answer 'what's happening
// with the indicator surface,' not 'how is our SOC performing.'

import { useMemo, useState } from "react";
import Link from "next/link";
import { useStore, useSourcesMap } from "@/lib/store";
import { ForecastChart, StatTile } from "@/components/dashboard";
import { TopScoredIndicators } from "@/components/dashboard/top-scored-indicators";
import { IndicatorQuickLook } from "@/components/workbench/indicator-quick-look";
import { ExportMenu } from "@/components/export/export-menu";
import {
  computeTopScoredInWindow,
  computeWindowOverview,
  type RankedRow,
} from "@/lib/week-overview";
import { forecastSeries } from "@/lib/forecast";
import type { ExportColumn } from "@/lib/export";
import { Eye, Inbox, Target, Users, Workflow } from "lucide-react";
import { cn } from "@/lib/utils";

const DAY_MS = 24 * 3600 * 1000;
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

  const [quickLookId, setQuickLookId] = useState<string | null>(null);

  // Forecast — daily indicator volume over the window, extended by
  // FORECAST_PROJECT_DAYS. Pure indicator-intrinsic: how much is arriving and
  // where the trend is headed. No customer-ops dimensions.
  const indicatorVolumeForecast = useMemo(
    () => forecastSeries(overview.newCount.series, FORECAST_PROJECT_DAYS),
    [overview.newCount.series]
  );

  // Export — slide-ready snapshot of the indicator-intrinsic metrics on
  // screen. Replaces the previous block-focused export with population +
  // patterns content.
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
    overview.topActivities.forEach((a, i) =>
      rows.push({ metric: `Top activity ${i + 1}`, value: `${a.label} · ${a.count}` })
    );
    return rows;
  }, [windowDays, overview]);

  const exportColumns: ExportColumn<{ metric: string; value: string }>[] = [
    { key: "metric", label: "Metric", value: (r) => r.metric },
    { key: "value", label: "Value", value: (r) => r.value },
  ];

  return (
    <>
    <div className="space-y-8">
      {/* Header — 30 / 90 toggle + export */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[16px] font-medium text-[#D6D8D8]">
            Indicator surface · last {windowDays} days
          </h2>
          <p className="mt-0.5 text-[13px] text-[#D6D8D8]/70">
            New arrivals, attribution, technique tagging, and a forward projection.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="inline-flex rounded-full border border-white/10 bg-card">
            {[30, 90].map((value) => {
              const active = windowDays === value;
              return (
                <button
                  key={value}
                  onClick={() => setWindowDays(value as Window)}
                  className={cn(
                    "px-3 py-1.5 text-[13px] transition-colors first:rounded-l-full last:rounded-r-full",
                    active
                      ? "bg-[#D6D8D8]/10 text-[#D6D8D8]"
                      : "text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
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
            label="Slide-ready export"
          />
        </div>
      </header>

      {/* 1 — Indicator overview (same shape as Patterns, scaled to the
         selected window). */}
      <section>
        <h3 className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
          Indicator overview · last {windowDays} days
        </h3>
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

      {/* 2 — Highest-scoring indicators that arrived in the window */}
      <section>
        <SectionHeader
          title={`Standouts · last ${windowDays} days`}
          subtitle="The specific indicators with the strongest evidence — click any row for a quick look."
        />
        <TopScoredIndicators
          rows={topScored}
          onSelect={setQuickLookId}
          windowDays={windowDays}
        />
      </section>

      {/* 3 — Patterns over the window */}
      <section>
        <SectionHeader
          title={`Patterns over the last ${windowDays} days`}
          subtitle="What's been prevalent in arrivals — who, how, and what kind."
        />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <RankedList
            label="Top threat groups"
            icon={Users}
            rows={overview.topGroups}
            emptyMessage="No attributed actors in this window's arrivals."
          />
          <RankedList
            label="Top techniques"
            icon={Target}
            rows={overview.topTechniques}
            emptyMessage="No ATT&CK techniques tagged in this window."
          />
          <RankedList
            label="Top activity classes"
            icon={Workflow}
            rows={overview.topActivities}
            emptyMessage="No new indicators in this window."
          />
        </div>
      </section>

      {/* 3 — Forward projection: indicator volume per day, +14 days */}
      <section>
        <SectionHeader
          title="Forward projection"
          subtitle={`Trailing ${windowDays} days · +${FORECAST_PROJECT_DAYS} day projection · 95% prediction band`}
        />
        <ForecastChart
          forecast={indicatorVolumeForecast}
          label="Indicators per day"
          color="rgb(125 211 252)"
        />
      </section>
    </div>
    {quickLookId && (
      <IndicatorQuickLook
        indicatorId={quickLookId}
        onClose={() => setQuickLookId(null)}
      />
    )}
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function SectionHeader({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="mb-3">
      <h2 className="text-[16px] font-medium text-[#D6D8D8]">{title}</h2>
      <p className="mt-0.5 text-[13px] text-[#D6D8D8]/70">{subtitle}</p>
    </div>
  );
}

function RankedList({
  label,
  icon: Icon,
  rows,
  emptyMessage,
}: {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  rows: RankedRow[];
  emptyMessage: string;
}) {
  return (
    <div className="rounded-xl border border-white/10 bg-card p-4">
      <div className="mb-3 flex items-center gap-1.5 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
        <Icon className="h-3 w-3" />
        {label}
      </div>
      {rows.length === 0 ? (
        <p className="text-[13px] text-[#D6D8D8]/65">{emptyMessage}</p>
      ) : (
        <ul className="space-y-1">
          {rows.map((row) => {
            const content = (
              <div className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 hover:bg-white/[0.04]">
                <span className="truncate text-[13px] text-[#D6D8D8]/85">{row.label}</span>
                <span className="shrink-0 font-mono tabular-nums text-[12px] text-[#D6D8D8]/65">
                  {row.count}
                </span>
              </div>
            );
            return (
              <li key={row.id}>{row.href ? <Link href={row.href}>{content}</Link> : content}</li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
