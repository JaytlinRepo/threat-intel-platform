"use client";

// Trends view — 30/90-day movement on indicator outcomes plus a forward
// projection. Strategic surface for the CISO per §10.1 (outcomes) and §10.3
// (forecasting via visualization). The forecast chart draws the trend; the
// analyst interprets. No narrative summaries.
//
// 30 days is the default; the segmented toggle in the header flips to 90.
// MTT-deploy is a proxy (median `now - createdAt` of blocked indicators) until
// a real `Indicator.publishedAt` lands — the tile carries an info icon
// explaining the proxy.

import { useMemo, useState } from "react";
import Link from "next/link";
import { useStore } from "@/lib/store";
import {
  DispositionOutcomesChart,
  ForecastChart,
  StatTile,
} from "@/components/dashboard";
import { ExportMenu } from "@/components/export/export-menu";
import {
  aggregateInternalVsExternalAttribution,
  aggregateSourcePerformance,
  monthOverMonthDelta,
  type MoMMetricKind,
  type SourcePerformanceRow,
} from "@/lib/dashboard-data";
import { forecastSeries } from "@/lib/forecast";
import type { Evidence } from "@/lib/types";
import type { ExportColumn } from "@/lib/export";
import {
  AlertTriangle,
  ArrowRight,
  Info,
  ShieldCheck,
  Timer,
  TrendingUp,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

const DAY_MS = 24 * 3600 * 1000;
const FORECAST_HISTORY_DAYS = 30;
const FORECAST_PROJECT_DAYS = 14;

type Window = 30 | 90;

export function TrendsView() {
  const [windowDays, setWindowDays] = useState<Window>(30);

  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const sources = useStore((s) => s.sources);
  const dispositions = useStore((s) => s.dispositions);
  const events = useStore((s) => s.events);

  const evidenceByIndicator = useMemo(() => {
    const map = new Map<string, Evidence[]>();
    for (const ev of evidence) {
      if (ev.subjectKind !== "indicator") continue;
      const list = map.get(ev.subjectId) ?? [];
      list.push(ev);
      map.set(ev.subjectId, list);
    }
    return map;
  }, [evidence]);

  const cutoff = Date.now() - windowDays * DAY_MS;

  // ── Headline metrics
  const blockedCount = useMemo(
    () =>
      dispositions.filter(
        (d) => d.outcome === "blocked" && new Date(d.deployedAt).getTime() >= cutoff
      ).length,
    [dispositions, cutoff]
  );
  const bypassedCount = useMemo(
    () =>
      dispositions.filter(
        (d) => d.outcome === "bypassed" && new Date(d.deployedAt).getTime() >= cutoff
      ).length,
    [dispositions, cutoff]
  );
  const blockRate = blockedCount + bypassedCount === 0
    ? 100
    : Math.round((blockedCount / (blockedCount + bypassedCount)) * 100);

  // MTT-deploy proxy — median (now - createdAt) of indicators that ended up
  // blocked in the window. The right answer is `publishedAt`; this is the
  // proxy until that field lands.
  const mttDeployHours = useMemo(() => {
    const blocked = dispositions.filter(
      (d) => d.outcome === "blocked" && new Date(d.deployedAt).getTime() >= cutoff
    );
    const deltas: number[] = [];
    for (const d of blocked) {
      const indicator = indicators.find((i) => i.id === d.indicatorId);
      if (!indicator) continue;
      const submitted = new Date(indicator.createdAt).getTime();
      const deployed = new Date(d.deployedAt).getTime();
      if (deployed >= submitted) deltas.push((deployed - submitted) / 3600 / 1000);
    }
    if (deltas.length === 0) return null;
    deltas.sort((a, b) => a - b);
    const mid = Math.floor(deltas.length / 2);
    return deltas.length % 2 === 0 ? (deltas[mid - 1] + deltas[mid]) / 2 : deltas[mid];
  }, [dispositions, indicators, cutoff]);

  // Internal vs external attribution — § 10.1 "blocks attributed to internal
  // intel vs external feeds"
  const attribution = useMemo(
    () =>
      aggregateInternalVsExternalAttribution(
        dispositions.filter((d) => new Date(d.deployedAt).getTime() >= cutoff),
        evidence,
        sources
      ),
    [dispositions, evidence, sources, cutoff]
  );

  // Source ROI (over the window)
  const sourceROI = useMemo(
    () => aggregateSourcePerformance(events, sources, dispositions, windowDays, evidenceByIndicator),
    [events, sources, dispositions, windowDays, evidenceByIndicator]
  );

  // MoM deltas — always 30d-vs-30d, even when the page is showing 90 days.
  // Trend stays comparable across window selections.
  const momMetrics: Array<{ kind: MoMMetricKind; label: string }> = [
    { kind: "blocks", label: "Blocks" },
    { kind: "bypasses", label: "Bypasses" },
    { kind: "false_positives", label: "False positives" },
    { kind: "submissions", label: "Submissions" },
  ];
  const momRows = useMemo(
    () => momMetrics.map((m) => ({ ...m, delta: monthOverMonthDelta(events, dispositions, m.kind) })),
    [events, dispositions]
  );

  // ── Forecasts — daily series over the trailing 30 days for indicator volume
  // and block rate. Linear extrapolation + 95% prediction band, +14 days out.
  const indicatorVolumeForecast = useMemo(() => {
    const daily = buildDailySeries({
      timestamps: indicators.map((i) => new Date(i.createdAt).getTime()),
      days: FORECAST_HISTORY_DAYS,
    });
    return forecastSeries(daily, FORECAST_PROJECT_DAYS);
  }, [indicators]);

  const blockRateForecast = useMemo(() => {
    const daily = buildDailyBlockRate(dispositions, FORECAST_HISTORY_DAYS);
    return forecastSeries(daily, FORECAST_PROJECT_DAYS);
  }, [dispositions]);

  // ── Export shape — a tabular snapshot of the metrics on screen so the
  // executive can paste it into a slide deck without screenshotting.
  const exportRows = useMemo(() => {
    const rows: Array<{ metric: string; value: string }> = [
      { metric: "Window", value: `${windowDays} days` },
      { metric: "Confirmed incidents prevented", value: String(blockedCount) },
      { metric: "Block rate", value: `${blockRate}%` },
      { metric: "Bypassed", value: String(bypassedCount) },
      { metric: "MTT-deploy (median hours)", value: mttDeployHours !== null ? mttDeployHours.toFixed(1) : "n/a" },
      { metric: "Internal-attributed blocks", value: String(attribution.internal) },
      { metric: "External-attributed blocks", value: String(attribution.external) },
      { metric: "Internal share", value: `${Math.round(attribution.ratioInternal * 100)}%` },
    ];
    for (const row of momRows) {
      const sign = row.delta.delta >= 0 ? "+" : "";
      rows.push({
        metric: `MoM ${row.label}`,
        value: `${row.delta.current} (this 30d) · ${row.delta.previous} (prior) · ${sign}${row.delta.delta}`,
      });
    }
    return rows;
  }, [windowDays, blockedCount, blockRate, bypassedCount, mttDeployHours, attribution, momRows]);

  const exportColumns: ExportColumn<{ metric: string; value: string }>[] = [
    { key: "metric", label: "Metric", value: (r) => r.metric },
    { key: "value", label: "Value", value: (r) => r.value },
  ];

  return (
    <div className="space-y-8">
      {/* Header — 30 / 90 toggle + export */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[16px] font-medium text-[#D6D8D8]">
            Outcomes over the last {windowDays} days
          </h2>
          <p className="mt-0.5 text-[13px] text-[#D6D8D8]/70">
            Confirmed prevention, attribution, and trend movement.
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
            filenameStem={`dashboard-${windowDays}d`}
            sheetName="Trends snapshot"
            label="Slide-ready export"
          />
        </div>
      </header>

      {/* 1 — Top metric strip */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <MetricCard
          label="Incidents prevented"
          value={blockedCount.toString()}
          icon={ShieldCheck}
          tone="emerald"
        />
        <MetricCard
          label="Block rate"
          value={`${blockRate}%`}
          icon={TrendingUp}
          tone="emerald"
        />
        <MetricCard
          label="MTT-deploy"
          value={mttDeployHours === null ? "—" : `${mttDeployHours.toFixed(1)}h`}
          icon={Timer}
          tone="muted"
          info="Median hours from indicator submission to disposition. Proxy until Indicator.publishedAt lands."
        />
        <MetricCard
          label="Internal share"
          value={`${Math.round(attribution.ratioInternal * 100)}%`}
          icon={ShieldCheck}
          tone="muted"
          info="Share of blocks attributed to internally-observed sources vs external feeds."
        />
      </section>

      {/* 2 — Disposition outcomes chart (windowed) */}
      <DispositionOutcomesChart windowDays={windowDays} />

      {/* 3 — Forecast — indicator volume + block rate */}
      <section>
        <SectionHeader
          title="Forward projection"
          subtitle={`Trailing ${FORECAST_HISTORY_DAYS} days · +${FORECAST_PROJECT_DAYS} day projection · 95% prediction band`}
        />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <ForecastChart
            forecast={indicatorVolumeForecast}
            label="Indicators per day"
            color="rgb(125 211 252)"
          />
          <ForecastChart
            forecast={blockRateForecast}
            label="Block rate (%)"
            color="rgb(110 231 183)"
          />
        </div>
      </section>

      {/* 4 — Source ROI table */}
      <section>
        <SectionHeader
          title="Source ROI"
          subtitle={`Past ${windowDays} days · contribution to outcomes`}
        />
        <div className="rounded-xl border border-white/10 bg-card overflow-hidden">
          <table className="w-full text-[14px]">
            <thead className="bg-white/[0.02] text-[12px] uppercase tracking-widest text-[#D6D8D8]/70">
              <tr>
                <th className="px-4 py-2 text-left font-medium">Source</th>
                <th className="px-4 py-2 text-left font-medium">Category</th>
                <th className="px-4 py-2 text-right font-medium">Blocks</th>
                <th className="px-4 py-2 text-right font-medium">FPs</th>
                <th className="px-4 py-2 text-right font-medium">Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {sourceROI.map((row) => (
                <SourceROIRow key={row.sourceId} row={row} />
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 5 — Internal vs external attribution */}
      <section>
        <SectionHeader
          title="Internal vs external attribution"
          subtitle={`Past ${windowDays} days · ${attribution.internal + attribution.external} blocked indicators`}
        />
        <AttributionBar internal={attribution.internal} external={attribution.external} />
      </section>

      {/* 6 — Month-over-month panel */}
      <section>
        <SectionHeader
          title="Month-over-month"
          subtitle="This 30-day window vs the prior 30-day window"
        />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {momRows.map((row) => (
            <MoMCard key={row.kind} label={row.label} current={row.delta.current} previous={row.delta.previous} />
          ))}
        </div>
      </section>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function buildDailySeries({
  timestamps,
  days,
}: {
  timestamps: number[];
  days: number;
}): number[] {
  const buckets = Array.from({ length: days }, () => 0);
  for (const t of timestamps) {
    const daysAgo = Math.floor((Date.now() - t) / DAY_MS);
    if (daysAgo < 0 || daysAgo >= days) continue;
    buckets[days - 1 - daysAgo] += 1;
  }
  return buckets;
}

function buildDailyBlockRate(
  dispositions: ReturnType<typeof useStore.getState>["dispositions"],
  days: number
): number[] {
  const blocks = Array.from({ length: days }, () => 0);
  const totals = Array.from({ length: days }, () => 0);
  for (const d of dispositions) {
    const t = new Date(d.deployedAt).getTime();
    const daysAgo = Math.floor((Date.now() - t) / DAY_MS);
    if (daysAgo < 0 || daysAgo >= days) continue;
    const idx = days - 1 - daysAgo;
    if (d.outcome === "blocked" || d.outcome === "bypassed") {
      totals[idx] += 1;
      if (d.outcome === "blocked") blocks[idx] += 1;
    }
  }
  return blocks.map((b, i) => (totals[i] === 0 ? 0 : Math.round((b / totals[i]) * 100)));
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

function MetricCard({
  label,
  value,
  icon: Icon,
  tone,
  info,
}: {
  label: string;
  value: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: "emerald" | "amber" | "muted";
  info?: string;
}) {
  const cls =
    tone === "emerald"
      ? "text-emerald-300"
      : tone === "amber"
      ? "text-amber-300"
      : "text-[#D6D8D8]";
  return (
    <div className="rounded-xl border border-white/10 bg-card p-4">
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-1.5 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
          <span>{label}</span>
          {info && (
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="text-[#D6D8D8]/55">
                  <Info className="h-3 w-3" />
                </span>
              </TooltipTrigger>
              <TooltipContent>{info}</TooltipContent>
            </Tooltip>
          )}
        </div>
        <Icon className={cn("h-4 w-4", cls)} />
      </div>
      <div className={cn("mt-3 font-mono text-[26px] leading-none font-semibold tabular-nums", cls)}>
        {value}
      </div>
    </div>
  );
}

function SourceROIRow({ row }: { row: SourcePerformanceRow }) {
  return (
    <tr>
      <td className="px-4 py-2 text-[#D6D8D8]">
        <Link href="/intelligence/sources" className="hover:underline underline-offset-2">
          {row.sourceName}
        </Link>
      </td>
      <td className="px-4 py-2 text-[13px] capitalize text-[#D6D8D8]/70">
        {row.category.replace(/_/g, " ")}
      </td>
      <td className="px-4 py-2 text-right font-mono tabular-nums text-emerald-300">
        {row.blocksContributed}
      </td>
      <td className="px-4 py-2 text-right font-mono tabular-nums text-amber-300">
        {row.falsePositives}
      </td>
      <td className="px-4 py-2 text-right text-[13px]">
        <Tooltip>
          <TooltipTrigger asChild>
            <Link
              href="/profile/integrations"
              className="inline-flex items-center gap-1 text-[#D6D8D8]/65 hover:text-[#D6D8D8]"
            >
              not configured <ArrowRight className="h-3 w-3" />
            </Link>
          </TooltipTrigger>
          <TooltipContent>
            Configure feed cost in /profile/integrations to populate this column.
          </TooltipContent>
        </Tooltip>
      </td>
    </tr>
  );
}

function AttributionBar({ internal, external }: { internal: number; external: number }) {
  const total = internal + external;
  if (total === 0) {
    return (
      <div className="rounded-xl border border-white/10 bg-card p-4 text-[14px] text-[#D6D8D8]/70">
        No blocks attributed yet in this window.
      </div>
    );
  }
  const internalPct = Math.round((internal / total) * 100);
  const externalPct = 100 - internalPct;
  return (
    <div className="rounded-xl border border-white/10 bg-card p-4">
      <div className="flex items-center justify-between text-[13px] text-[#D6D8D8]/85">
        <span>
          Internal · <span className="font-mono tabular-nums">{internal}</span> blocks
        </span>
        <span>
          External · <span className="font-mono tabular-nums">{external}</span> blocks
        </span>
      </div>
      <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-white/[0.04]">
        <div
          className="h-full bg-[hsl(var(--brand-cyan))]/70"
          style={{ width: `${internalPct}%` }}
        />
        <div
          className="h-full bg-emerald-400/60"
          style={{ width: `${externalPct}%` }}
        />
      </div>
      <div className="mt-2 flex justify-between text-[12px] text-[#D6D8D8]/65">
        <span>{internalPct}%</span>
        <span>{externalPct}%</span>
      </div>
    </div>
  );
}

function MoMCard({ label, current, previous }: { label: string; current: number; previous: number }) {
  const delta = current - previous;
  const sign = delta > 0 ? "+" : "";
  const deltaPct =
    previous === 0 ? (current === 0 ? 0 : 100) : Math.round((delta / previous) * 100);
  const trendIsGood = label === "Blocks" ? delta > 0 : delta < 0;
  const tone =
    delta === 0 ? "text-[#D6D8D8]/70" : trendIsGood ? "text-emerald-300" : "text-amber-300";
  return (
    <div className="rounded-xl border border-white/10 bg-card p-4">
      <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">{label}</div>
      <div className="mt-3 flex items-baseline gap-3">
        <div className="font-mono text-[22px] font-semibold tabular-nums text-[#D6D8D8]">
          {current}
        </div>
        <div className="text-[12px] text-[#D6D8D8]/65">
          vs <span className="font-mono tabular-nums">{previous}</span> prior
        </div>
      </div>
      <div className={cn("mt-2 inline-flex items-center gap-1 font-mono text-[13px] tabular-nums", tone)}>
        <TrendingUp className={cn("h-3 w-3", delta < 0 && "rotate-180")} />
        {sign}{delta} ({sign}{deltaPct}%)
      </div>
    </div>
  );
}

// Pull StatTile in case future revisions need it locally — silence the
// unused-import linter without breaking the barrel surface.
void StatTile;
void AlertTriangle;
