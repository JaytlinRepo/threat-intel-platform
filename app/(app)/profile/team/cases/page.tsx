"use client";

// Team › Cases — admin case-management view. Counts open + by-assignee + closed
// this week. Distinct from the Workbench Cases tab (which is the analyst's own
// case detail). This is the management lens.

import { useMemo } from "react";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { useIsAdmin } from "@/components/profile/use-current-user";
import { ProfileAdminDenied, ProfileMetricTile } from "@/components/profile/profile-detail-shared";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { aggregateAnalystWorkload } from "@/lib/dashboard-data";

const WEEK_MS = 7 * 24 * 3600 * 1000;

export default function TeamCasesPage() {
  const cases = useStore((s) => s.cases);
  const users = useStore((s) => s.users);
  const isAdmin = useIsAdmin();

  const stats = useMemo(() => {
    const cutoff = Date.now() - WEEK_MS;
    const open = cases.filter((c) => c.status === "open").length;
    const inProgress = cases.filter((c) => c.status === "in_progress").length;
    const closedThisWeek = cases.filter(
      (c) => c.closedAt && new Date(c.closedAt).getTime() >= cutoff
    ).length;
    return { open, inProgress, closedThisWeek };
  }, [cases]);

  const workload = useMemo(() => aggregateAnalystWorkload(cases, users), [cases, users]);
  const maxTotal = Math.max(1, ...workload.map((r) => r.total));

  const byAssignee = useMemo(() => {
    const usersById = new Map(users.map((u) => [u.id, u]));
    const map = new Map<string, { open: number; inProgress: number; closed: number }>();
    for (const c of cases) {
      const bucket = map.get(c.assignedTo) ?? { open: 0, inProgress: 0, closed: 0 };
      if (c.status === "open") bucket.open += 1;
      else if (c.status === "in_progress") bucket.inProgress += 1;
      else if (c.closedAt) bucket.closed += 1;
      map.set(c.assignedTo, bucket);
    }
    return Array.from(map.entries())
      .map(([id, counts]) => ({
        id,
        fullName: usersById.get(id)?.fullName ?? id,
        ...counts,
      }))
      .sort((a, b) => b.open + b.inProgress - (a.open + a.inProgress));
  }, [cases, users]);

  if (!isAdmin) return <ProfileAdminDenied />;

  return (
    <div className="space-y-6">
      <header>
        <div className="flex items-center gap-2">
          <h2 className="text-[20px] font-medium text-foreground">Cases &amp; workload</h2>
          <TooltipInfo>
            Case counts and per-analyst load — the management view of operational work.
          </TooltipInfo>
        </div>
      </header>

      <section className="grid grid-cols-3 gap-3">
        <ProfileMetricTile label="Open" value={stats.open} />
        <ProfileMetricTile label="In progress" value={stats.inProgress} />
        <ProfileMetricTile label="Closed · 7d" value={stats.closedThisWeek} />
      </section>

      <section>
        <div className="mb-3 flex items-center gap-2">
          <h3 className="text-[16px] font-medium text-foreground">Workload distribution</h3>
          <TooltipInfo>
            Open and in-progress cases per analyst — for rebalancing assignments.
          </TooltipInfo>
        </div>
        <div className="rounded-xl border border-foreground/10 bg-card p-4">
          {workload.length === 0 ? (
            <p className="text-[14px] text-foreground/70">No active cases right now.</p>
          ) : (
            <ul className="space-y-3">
              {workload.map((row) => (
                <li key={row.analystId}>
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="text-foreground">{row.fullName}</span>
                    <span className="font-mono tabular-nums text-foreground/80">
                      {row.openCases} open · {row.inProgressCases} in progress
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-foreground/[0.04] dark:bg-black/20">
                    <div
                      className="h-full bg-[hsl(var(--brand-cyan))]/70"
                      style={{ width: `${(row.total / maxTotal) * 100}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section>
        <div className="mb-3 flex items-center gap-2">
          <h3 className="text-[16px] font-medium text-foreground">By assignee</h3>
          <TooltipInfo>Current load and recent throughput per analyst.</TooltipInfo>
        </div>
        <div className="overflow-hidden rounded-xl border border-foreground/10 bg-card">
          <table className="w-full text-[14px]">
            <thead className="bg-foreground/[0.02] text-[12px] uppercase tracking-widest text-foreground/70">
              <tr>
                <th className="px-4 py-2 text-left font-medium">Analyst</th>
                <th className="px-4 py-2 text-right font-medium">Open</th>
                <th className="px-4 py-2 text-right font-medium">In progress</th>
                <th className="px-4 py-2 text-right font-medium">Closed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-foreground/[0.06]">
              {byAssignee.map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-2.5 text-foreground">{row.fullName}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{row.open}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{row.inProgress}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-foreground/70">
                    {row.closed}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Link
          href="/workbench/cases"
          className="mt-3 inline-flex text-[13px] text-foreground/70 hover:text-foreground"
        >
          See individual cases →
        </Link>
      </section>
    </div>
  );
}
