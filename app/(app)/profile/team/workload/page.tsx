"use client";

// Team › Workload — admin-only. Open + in-progress case counts per analyst.

import { useMemo } from "react";
import { useStore } from "@/lib/store";
import { aggregateAnalystWorkload } from "@/lib/dashboard-data";
import { Lock } from "lucide-react";

export default function TeamWorkloadPage() {
  const cases = useStore((s) => s.cases);
  const users = useStore((s) => s.users);
  const currentUser = useStore((s) => s.currentUser());
  const isAdmin = currentUser.role === "admin";

  const workload = useMemo(() => aggregateAnalystWorkload(cases, users), [cases, users]);
  const maxTotal = Math.max(1, ...workload.map((r) => r.total));

  if (!isAdmin) return <PermissionDenied />;

  return (
    <div className="space-y-6">
      <header>
        <h2 className="text-[20px] font-medium text-[#D6D8D8]">Workload</h2>
        <p className="mt-1 text-[14px] text-[#D6D8D8]/70">
          Open + in-progress cases per analyst. Distribution view for rebalancing.
        </p>
      </header>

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
            Admin only
          </div>
          <p className="mt-1 text-[14px] text-[#D6D8D8]/85">
            Team management is admin-only. Contact your admin if you need access.
          </p>
        </div>
      </div>
    </div>
  );
}
