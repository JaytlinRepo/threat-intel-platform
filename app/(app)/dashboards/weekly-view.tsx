"use client";

// 7-day CTI-lead view — operational pulse for the team lead per §10.1.
// Per-analyst quality + volume, source performance, IR coverage, workload,
// bypass causes. Mostly trend lines + comparative tables.
//
// Every section consumes the pure aggregation helpers in lib/dashboard-data.ts
// over the prior seven days. No new mutations; reads from the existing store.

import { useMemo } from "react";
import { useStore } from "@/lib/store";
import { StatTile } from "@/components/dashboard";
import {
  aggregateAnalystWorkload,
  aggregateBypassPatterns,
  aggregateSourcePerformance,
  type SourcePerformanceRow,
} from "@/lib/dashboard-data";
import type { Evidence } from "@/lib/types";
import {
  Activity,
  AlertTriangle,
  Briefcase,
  Inbox,
  ShieldCheck,
  Users,
} from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

const WINDOW_DAYS = 7;
const DAY_MS = 24 * 3600 * 1000;

export function WeeklyView() {
  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const sources = useStore((s) => s.sources);
  const dispositions = useStore((s) => s.dispositions);
  const events = useStore((s) => s.events);
  const cases = useStore((s) => s.cases);
  const users = useStore((s) => s.users);
  const irs = useStore((s) => s.intelligenceRequirements);
  const groups = useStore((s) => s.threatGroups);
  const currentUser = useStore((s) => s.users.find((u) => u.id === s.currentUserId)!);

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

  // ── Top strip metrics (current values + 7-day series for sparkline)
  const weeklyMetrics = useMemo(() => {
    return buildWeeklyMetrics({ indicators, cases, dispositions, events, cutoff });
  }, [indicators, cases, dispositions, events, cutoff]);

  // ── Per-analyst quality + volume table — limited to the user's team
  const teamRows = useMemo(() => {
    const team = users.filter((u) => u.team === currentUser.team);
    return team
      .map((u) => {
        const submitted = indicators.filter(
          (i) => i.submittedBy === u.id && new Date(i.createdAt).getTime() >= cutoff
        ).length;
        const resolved = cases.filter((c) => {
          if (c.assignedTo !== u.id) return false;
          if (!c.closedAt) return false;
          return new Date(c.closedAt).getTime() >= cutoff;
        }).length;
        return {
          user: u,
          submitted,
          resolved,
        };
      })
      .sort((a, b) => b.submitted - a.submitted);
  }, [users, currentUser, indicators, cases, cutoff]);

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

  // ── Workload distribution
  const workload = useMemo(() => aggregateAnalystWorkload(cases, users), [cases, users]);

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
            label="Cases opened"
            value={weeklyMetrics.casesOpened.value}
            icon={Briefcase}
            tone="muted"
            series={weeklyMetrics.casesOpened.series}
          />
          <StatTile
            label="Cases resolved"
            value={weeklyMetrics.casesResolved.value}
            icon={Briefcase}
            tone="internal"
            series={weeklyMetrics.casesResolved.series}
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

      {/* 2 — Per-analyst quality + volume */}
      <section>
        <SectionHeader title="Team quality + volume" subtitle="Past 7 days, your team" />
        <div className="rounded-xl border border-white/10 bg-card overflow-hidden">
          <table className="w-full text-[14px]">
            <thead className="bg-white/[0.02] text-[12px] uppercase tracking-widest text-[#D6D8D8]/70">
              <tr>
                <th className="px-4 py-2 text-left font-medium">Analyst</th>
                <th className="px-4 py-2 text-right font-medium">Quality</th>
                <th className="px-4 py-2 text-right font-medium">Override rate</th>
                <th className="px-4 py-2 text-right font-medium">Submitted (7d)</th>
                <th className="px-4 py-2 text-right font-medium">Resolved (7d)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {teamRows.map(({ user, submitted, resolved }) => (
                <tr key={user.id}>
                  <td className="px-4 py-2 text-[#D6D8D8]">
                    <div className="font-medium">{user.fullName}</div>
                    {user.positionTitle && (
                      <div className="text-[12px] text-[#D6D8D8]/65">{user.positionTitle}</div>
                    )}
                  </td>
                  <td className="px-4 py-2 text-right font-mono tabular-nums">
                    {user.qualityScore !== undefined ? `${Math.round(user.qualityScore * 100)}%` : "—"}
                  </td>
                  <td className="px-4 py-2 text-right font-mono tabular-nums">
                    {user.overrideRate !== undefined ? `${Math.round(user.overrideRate * 100)}%` : "—"}
                  </td>
                  <td className="px-4 py-2 text-right font-mono tabular-nums">{submitted}</td>
                  <td className="px-4 py-2 text-right font-mono tabular-nums">{resolved}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3 — Source performance */}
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

      {/* 5 — Workload distribution */}
      <section>
        <SectionHeader title="Workload distribution" subtitle="Open + in-progress cases per analyst" />
        <div className="rounded-xl border border-white/10 bg-card p-4">
          <ul className="space-y-2">
            {workload.length === 0 && (
              <li className="text-[14px] text-[#D6D8D8]/70">
                Nobody has open or in-progress cases right now.
              </li>
            )}
            {workload.map((row) => {
              const maxTotal = workload[0]?.total ?? 1;
              const pct = (row.total / Math.max(maxTotal, 1)) * 100;
              return (
                <li key={row.analystId} className="flex items-center gap-3">
                  <div className="w-40 shrink-0 text-[14px] text-[#D6D8D8]">{row.fullName}</div>
                  <div className="relative h-3 flex-1 overflow-hidden rounded-full bg-white/[0.04]">
                    <div
                      className="absolute inset-y-0 left-0 rounded-full bg-[hsl(var(--brand-cyan))]/70"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="w-24 shrink-0 text-right font-mono text-[13px] tabular-nums text-[#D6D8D8]">
                    {row.openCases} open · {row.inProgressCases} active
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* 6 — Bypass causes */}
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
  casesOpened: WeeklyMetric;
  casesResolved: WeeklyMetric;
  bypassed: WeeklyMetric;
}

function buildWeeklyMetrics({
  indicators,
  cases,
  dispositions,
  events,
  cutoff,
}: {
  indicators: ReturnType<typeof useStore.getState>["indicators"];
  cases: ReturnType<typeof useStore.getState>["cases"];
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
  const caseCreatedTimes = cases.map((c) => new Date(c.createdAt).getTime());
  const caseResolvedTimes = cases
    .filter((c) => !!c.closedAt)
    .map((c) => new Date(c.closedAt as string).getTime());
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
    casesOpened: {
      value: caseCreatedTimes.filter(withinWindow).length,
      series: dailyBuckets(withinWindow, caseCreatedTimes),
    },
    casesResolved: {
      value: caseResolvedTimes.filter(withinWindow).length,
      series: dailyBuckets(withinWindow, caseResolvedTimes),
    },
    bypassed: {
      value: bypassedTimes.filter(withinWindow).length,
      series: dailyBuckets(withinWindow, bypassedTimes),
    },
  };
}
