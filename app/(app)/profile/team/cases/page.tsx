"use client";

// Team › Cases — admin case-management view. Counts open + by-assignee + closed
// this week. Distinct from the Workbench Cases tab (which is the analyst's own
// case detail). This is the management lens.

import { useMemo } from "react";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { aggregateAnalystWorkload } from "@/lib/dashboard-data";
import { Lock } from "lucide-react";

const WEEK_MS = 7 * 24 * 3600 * 1000;

export default function TeamCasesPage() {
  const cases = useStore((s) => s.cases);
  const users = useStore((s) => s.users);
  const currentUser = useStore((s) => s.currentUser());
  const isAdmin = currentUser.role === "admin";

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

  if (!isAdmin) return <PermissionDenied />;

  return (
    <div className="space-y-6">
      <header>
        <h2 className="text-[20px] font-medium text-[#D6D8D8]">Cases &amp; workload</h2>
        <p className="mt-1 text-[14px] text-[#D6D8D8]/70">
          Case counts and per-analyst load — the management view of operational work.
        </p>
      </header>

      <section className="grid grid-cols-3 gap-3">
        <StatCard label="Open" value={stats.open} />
        <StatCard label="In progress" value={stats.inProgress} />
        <StatCard label="Closed · 7d" value={stats.closedThisWeek} />
      </section>

      <section>
        <div className="mb-3">
          <h3 className="text-[16px] font-medium text-[#D6D8D8]">Workload distribution</h3>
          <p className="mt-0.5 text-[13px] text-[#D6D8D8]/70">
            Open and in-progress cases per analyst — for rebalancing assignments.
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-card p-4">
          {workload.length === 0 ? (
            <p className="text-[14px] text-[#D6D8D8]/70">No active cases right now.</p>
          ) : (
            <ul className="space-y-3">
              {workload.map((row) => (
                <li key={row.analystId}>
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="text-[#D6D8D8]">{row.fullName}</span>
                    <span className="font-mono tabular-nums text-[#D6D8D8]/80">
                      {row.openCases} open · {row.inProgressCases} in progress
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/[0.04]">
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
        <div className="mb-3">
          <h3 className="text-[16px] font-medium text-[#D6D8D8]">By assignee</h3>
          <p className="mt-0.5 text-[13px] text-[#D6D8D8]/70">
            Current load and recent throughput per analyst.
          </p>
        </div>
        <div className="overflow-hidden rounded-xl border border-white/10 bg-card">
          <table className="w-full text-[14px]">
            <thead className="bg-white/[0.02] text-[12px] uppercase tracking-widest text-[#D6D8D8]/70">
              <tr>
                <th className="px-4 py-2 text-left font-medium">Analyst</th>
                <th className="px-4 py-2 text-right font-medium">Open</th>
                <th className="px-4 py-2 text-right font-medium">In progress</th>
                <th className="px-4 py-2 text-right font-medium">Closed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {byAssignee.map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-2.5 text-[#D6D8D8]">{row.fullName}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{row.open}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{row.inProgress}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#D6D8D8]/70">
                    {row.closed}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Link
          href="/workbench/cases"
          className="mt-3 inline-flex text-[13px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
        >
          See individual cases →
        </Link>
      </section>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-white/10 bg-card p-4">
      <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">{label}</div>
      <div className="mt-2 font-mono text-[24px] font-semibold tabular-nums text-[#D6D8D8]">
        {value}
      </div>
    </div>
  );
}

function PermissionDenied() {
  return (
    <div className="rounded-xl border border-white/10 bg-card p-8">
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-md bg-white/[0.06]">
          <Lock className="h-4 w-4 text-[#D6D8D8]/80" />
        </span>
        <div>
          <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
            Tenant admin only
          </div>
          <p className="mt-1 text-[14px] text-[#D6D8D8]/85">
            Team management is admin-only. Contact your admin if you need access.
          </p>
        </div>
      </div>
    </div>
  );
}
