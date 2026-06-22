"use client";

// Team › Analyst quality — admin-only. Lifted out of the indicator dashboards
// (the platform is indicators-first; team management lives in the user's own
// account area). Shows quality score + override rate per analyst.

import { useMemo } from "react";
import { useStore } from "@/lib/store";
import { Lock } from "lucide-react";
import { cn } from "@/lib/utils";

export default function TeamQualityPage() {
  const users = useStore((s) => s.users);
  const currentUser = useStore((s) => s.currentUser());
  const isAdmin = currentUser.role === "admin";

  const rows = useMemo(
    () =>
      users
        .filter((u) => u.role !== "admin")
        .map((u) => ({
          id: u.id,
          fullName: u.fullName,
          positionTitle: u.positionTitle ?? "—",
          team: u.team,
          qualityScore: u.qualityScore ?? null,
          overrideRate: u.overrideRate ?? null,
        }))
        .sort((a, b) => (b.qualityScore ?? 0) - (a.qualityScore ?? 0)),
    [users]
  );

  if (!isAdmin) return <PermissionDenied />;

  return (
    <div className="space-y-6">
      <header>
        <h2 className="text-[20px] font-medium text-[#D6D8D8]">Analyst quality</h2>
        <p className="mt-1 text-[14px] text-[#D6D8D8]/70">
          Promotion accuracy and override rate per analyst. Defensive metrics for calibration —
          not a leaderboard.
        </p>
      </header>

      <div className="overflow-hidden rounded-xl border border-white/10 bg-card">
        <table className="w-full text-[14px]">
          <thead className="bg-white/[0.02] text-[12px] uppercase tracking-widest text-[#D6D8D8]/70">
            <tr>
              <th className="px-4 py-2 text-left font-medium">Analyst</th>
              <th className="px-4 py-2 text-left font-medium">Team</th>
              <th className="px-4 py-2 text-right font-medium">Quality</th>
              <th className="px-4 py-2 text-right font-medium">Override rate</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {rows.map((row) => (
              <tr key={row.id}>
                <td className="px-4 py-2.5 text-[#D6D8D8]">
                  <div>{row.fullName}</div>
                  <div className="text-[12px] text-[#D6D8D8]/65">{row.positionTitle}</div>
                </td>
                <td className="px-4 py-2.5 text-[13px] capitalize text-[#D6D8D8]/70">
                  {row.team.replace(/_/g, " ")}
                </td>
                <td
                  className={cn(
                    "px-4 py-2.5 text-right font-mono tabular-nums",
                    row.qualityScore === null
                      ? "text-[#D6D8D8]/55"
                      : row.qualityScore >= 0.8
                      ? "text-emerald-300"
                      : row.qualityScore >= 0.65
                      ? "text-[#D6D8D8]"
                      : "text-amber-300"
                  )}
                >
                  {row.qualityScore === null ? "—" : `${Math.round(row.qualityScore * 100)}%`}
                </td>
                <td
                  className={cn(
                    "px-4 py-2.5 text-right font-mono tabular-nums",
                    row.overrideRate === null
                      ? "text-[#D6D8D8]/55"
                      : row.overrideRate <= 0.1
                      ? "text-emerald-300"
                      : row.overrideRate <= 0.2
                      ? "text-[#D6D8D8]"
                      : "text-amber-300"
                  )}
                >
                  {row.overrideRate === null ? "—" : `${Math.round(row.overrideRate * 100)}%`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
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
