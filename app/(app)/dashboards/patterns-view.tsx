"use client";

// Patterns view — what happened across the indicator surface this week.
// Source performance, IR coverage, bypass causes, indicator volume trends.
// Every section consumes the pure aggregation helpers in lib/dashboard-data.ts
// over the prior seven days. Indicator-first only — team-management content
// (per-analyst rows, workload bars, cases tiles) lives under /profile/team.

import { useMemo } from "react";
import { useStore } from "@/lib/store";
import { StatTile } from "@/components/dashboard";
import {
  aggregateBypassPatterns,
  aggregateSourcePerformance,
  type SourcePerformanceRow,
} from "@/lib/dashboard-data";
import type { Evidence } from "@/lib/types";
import { AlertTriangle, Inbox, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

const WINDOW_DAYS = 7;
const DAY_MS = 24 * 3600 * 1000;

export function PatternsView() {
  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const sources = useStore((s) => s.sources);
  const dispositions = useStore((s) => s.dispositions);
  const events = useStore((s) => s.events);
  const irs = useStore((s) => s.intelligenceRequirements);
  const groups = useStore((s) => s.threatGroups);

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

  const cutoff = Date.now() - WINDOW_DAYS * DAY_MS;

  // ── Top strip metrics (current values + 7-day series for sparkline).
  // Indicator-focused only: submitted / promoted / bypassed.
  const weeklyMetrics = useMemo(() => {
    return buildWeeklyMetrics({ indicators, dispositions, events, cutoff });
  }, [indicators, dispositions, events, cutoff]);

  // ── Source performance
  const sourcePerformance = useMemo(
    () => aggregateSourcePerformance(events, sources, dispositions, WINDOW_DAYS, evidenceByIndicator),
    [events, sources, dispositions, evidenceByIndicator]
  );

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

  // ── Bypass patterns (7 days, every cause)
  const bypassPatterns = useMemo(
    () => aggregateBypassPatterns(dispositions, WINDOW_DAYS),
    [dispositions]
  );

  return (
    <div className="space-y-8">
      {/* 1 — Top strip metrics */}
      <section>
        <h2 className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
          This week at a glance
        </h2>
        <div className="mt-3 grid grid-cols-2 md:grid-cols-5 gap-3">
          <StatTile
            label="Submitted"
            value={weeklyMetrics.submitted.value}
            icon={Inbox}
            tone="muted"
            series={weeklyMetrics.submitted.series}
            growthIsGood
          />
          <StatTile
            label="Promoted"
            value={weeklyMetrics.promoted.value}
            icon={ShieldCheck}
            tone="internal"
            series={weeklyMetrics.promoted.series}
            growthIsGood
          />
          <StatTile
            label="Bypassed"
            value={weeklyMetrics.bypassed.value}
            icon={AlertTriangle}
            tone={weeklyMetrics.bypassed.value > 0 ? "high" : "muted"}
            series={weeklyMetrics.bypassed.series}
          />
        </div>
      </section>

      {/* 2 — Source performance */}
      <section>
        <SectionHeader title="Source performance" subtitle="Past 7 days · reliability change + outcomes" />
        <div className="rounded-xl border border-white/10 bg-card overflow-hidden">
          <table className="w-full text-[14px]">
            <thead className="bg-white/[0.02] text-[12px] uppercase tracking-widest text-[#D6D8D8]/70">
              <tr>
                <th className="px-4 py-2 text-left font-medium">Source</th>
                <th className="px-4 py-2 text-left font-medium">Category</th>
                <th className="px-4 py-2 text-right font-medium">Reliability</th>
                <th className="px-4 py-2 text-right font-medium">7d delta</th>
                <th className="px-4 py-2 text-right font-medium">Blocks</th>
                <th className="px-4 py-2 text-right font-medium">FPs</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {sourcePerformance.map((row) => (
                <SourcePerformanceTableRow key={row.sourceId} row={row} />
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 4 — IR coverage */}
      <section>
        <SectionHeader title="Intelligence requirement coverage" subtitle="Past 7 days · matches per active IR" />
        <div className="rounded-xl border border-white/10 bg-card overflow-hidden">
          <ul className="divide-y divide-white/[0.06]">
            {irCoverage.map(({ ir, matches }) => (
              <li key={ir.id} className="flex items-center justify-between px-4 py-3">
                <div className="min-w-0">
                  <div className="text-[14px] text-[#D6D8D8]">{ir.pir}</div>
                  <div className="text-[12px] text-[#D6D8D8]/65 capitalize">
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

      {/* 5 — Bypass causes */}
      <section>
        <SectionHeader title="Bypass causes" subtitle="Past 7 days · every cause that fired" />
        <div className="rounded-xl border border-white/10 bg-card p-4">
          {bypassPatterns.length === 0 ? (
            <p className="text-[14px] text-[#D6D8D8]/70">
              No bypasses in the past week. This is what good looks like.
            </p>
          ) : (
            <ul className="space-y-2">
              {bypassPatterns.map((row) => (
                <li key={row.cause} className="flex items-center justify-between">
                  <span className="capitalize text-[14px] text-[#D6D8D8]/90">
                    {row.cause.replace(/_/g, " ")}
                  </span>
                  <span className="font-mono tabular-nums text-[14px] text-amber-300">
                    {row.count}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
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

function SourcePerformanceTableRow({ row }: { row: SourcePerformanceRow }) {
  const deltaSign = row.deltaInWindow > 0 ? "+" : "";
  const deltaCls =
    row.deltaInWindow > 0
      ? "text-emerald-300"
      : row.deltaInWindow < 0
      ? "text-amber-300"
      : "text-[#D6D8D8]/70";
  return (
    <tr>
      <td className="px-4 py-2 text-[#D6D8D8]">
        <Link
          href="/intelligence/sources"
          className="hover:underline underline-offset-2"
        >
          {row.sourceName}
        </Link>
      </td>
      <td className="px-4 py-2 text-[13px] capitalize text-[#D6D8D8]/70">
        {row.category.replace(/_/g, " ")}
      </td>
      <td className="px-4 py-2 text-right font-mono tabular-nums">
        {Math.round(row.reliability * 100)}%
      </td>
      <td className={cn("px-4 py-2 text-right font-mono tabular-nums", deltaCls)}>
        {row.deltaInWindow === 0
          ? "—"
          : `${deltaSign}${row.deltaInWindow.toFixed(2)}`}
      </td>
      <td className="px-4 py-2 text-right font-mono tabular-nums text-emerald-300">
        {row.blocksContributed}
      </td>
      <td className="px-4 py-2 text-right font-mono tabular-nums text-amber-300">
        {row.falsePositives}
      </td>
    </tr>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

interface WeeklyMetric {
  value: number;
  series: number[];
}

interface WeeklyMetrics {
  submitted: WeeklyMetric;
  promoted: WeeklyMetric;
  bypassed: WeeklyMetric;
}

function buildWeeklyMetrics({
  indicators,
  dispositions,
  events,
  cutoff,
}: {
  indicators: ReturnType<typeof useStore.getState>["indicators"];
  dispositions: ReturnType<typeof useStore.getState>["dispositions"];
  events: ReturnType<typeof useStore.getState>["events"];
  cutoff: number;
}): WeeklyMetrics {
  const dailyBuckets = (predicate: (timestamp: number) => boolean, source: number[]): number[] => {
    // Build a per-day count series oldest → newest across the 7-day window.
    const buckets = Array.from({ length: WINDOW_DAYS }, () => 0);
    for (const t of source) {
      if (!predicate(t)) continue;
      const daysAgo = Math.floor((Date.now() - t) / DAY_MS);
      if (daysAgo < 0 || daysAgo >= WINDOW_DAYS) continue;
      buckets[WINDOW_DAYS - 1 - daysAgo] += 1;
    }
    return buckets;
  };

  const submittedTimes = indicators.map((i) => new Date(i.createdAt).getTime());
  const promotedTimes = events
    .filter((e) => e.kind === "indicator.promoted")
    .map((e) => new Date(e.at).getTime());
  const bypassedTimes = dispositions
    .filter((d) => d.outcome === "bypassed")
    .map((d) => new Date(d.deployedAt).getTime());

  const withinWindow = (t: number) => t >= cutoff;

  return {
    submitted: {
      value: submittedTimes.filter(withinWindow).length,
      series: dailyBuckets(withinWindow, submittedTimes),
    },
    promoted: {
      value: promotedTimes.filter(withinWindow).length,
      series: dailyBuckets(withinWindow, promotedTimes),
    },
    bypassed: {
      value: bypassedTimes.filter(withinWindow).length,
      series: dailyBuckets(withinWindow, bypassedTimes),
    },
  };
}
