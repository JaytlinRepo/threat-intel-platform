"use client";

// Patterns view — what happened across the indicator surface this week.
// Source performance, IR coverage, bypass causes, indicator volume trends.
// Every section consumes the pure aggregation helpers in lib/dashboard-data.ts
// over the prior seven days. Indicator-first only — team-management content
// (per-analyst rows, workload bars, cases tiles) lives under /profile/team.

import { useMemo, useState } from "react";
import { useStore, useSourcesMap } from "@/lib/store";
import { StatTile } from "@/components/dashboard";
import { TopScoredIndicators } from "@/components/dashboard/top-scored-indicators";
import { IndicatorQuickLook } from "@/components/workbench/indicator-quick-look";
import {
  aggregateBypassPatterns,
  aggregateSourcePerformance,
  type SourcePerformanceRow,
} from "@/lib/dashboard-data";
import {
  computeWeekOverview,
  computeTopScoredInWindow,
  type RankedRow,
} from "@/lib/week-overview";
import type { Evidence } from "@/lib/types";
import { Eye, Inbox, Target, Users, Workflow } from "lucide-react";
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

  const [quickLookId, setQuickLookId] = useState<string | null>(null);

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
    <>
    <div className="space-y-8">
      {/* 1 — Weekly indicator overview */}
      <section>
        <div className="space-y-1">
          <h2 className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
            Indicator overview · this week
          </h2>
          <p className="max-w-2xl text-[13px] text-[#D6D8D8]/70">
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

      {/* 2 — Highest-scoring indicators this week */}
      <section>
        <SectionHeader
          title="Standouts this week"
          subtitle="The specific indicators with the strongest evidence — click any row for a quick look."
        />
        <TopScoredIndicators rows={topScored} onSelect={setQuickLookId} windowDays={7} />
      </section>

      {/* 3 — Patterns this week: top groups / techniques / activity classes */}
      <section>
        <SectionHeader
          title="Patterns this week"
          subtitle="What's prevalent in this week's arrivals — who, how, and what kind."
        />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <RankedList
            label="Top threat groups"
            icon={Users}
            rows={overview.topGroups}
            emptyMessage="No attributed actors in this week's arrivals."
          />
          <RankedList
            label="Top techniques"
            icon={Target}
            rows={overview.topTechniques}
            emptyMessage="No ATT&CK techniques tagged this week."
          />
          <RankedList
            label="Top activity classes"
            icon={Workflow}
            rows={overview.topActivities}
            emptyMessage="No new indicators this week."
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

// Ranked list — small card that shows the top N rows for a pattern dimension
// (top groups / techniques / activity classes this week). Each row renders as
// a link when the helper supplied one (e.g. threat-group records); otherwise
// as a plain row.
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
              <li key={row.id}>
                {row.href ? <Link href={row.href}>{content}</Link> : content}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
