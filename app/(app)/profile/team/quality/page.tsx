"use client";

// Team › Analyst quality — admin-only. Lifted out of the indicator dashboards
// (the platform is indicators-first; team management lives in the user's own
// account area). Shows quality score + override rate per analyst.

import { useMemo } from "react";
import { useStore } from "@/lib/store";
import { useIsAdmin } from "@/components/profile/use-current-user";
import { ProfileAdminDenied } from "@/components/profile/profile-detail-shared";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { cn } from "@/lib/utils";

export default function TeamQualityPage() {
  const users = useStore((s) => s.users);
  const isAdmin = useIsAdmin();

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

  if (!isAdmin) return <ProfileAdminDenied />;

  return (
    <div className="space-y-6">
      <header>
        <div className="flex items-center gap-2">
          <h2 className="text-[20px] font-medium text-foreground">Analyst quality</h2>
          <TooltipInfo>
            Promotion accuracy and override rate per analyst. Defensive metrics for calibration —
            not a leaderboard.
          </TooltipInfo>
        </div>
      </header>

      <div className="overflow-hidden rounded-xl border border-foreground/10 bg-card">
        <table className="w-full text-[14px]">
          <thead className="bg-foreground/[0.02] text-[12px] uppercase tracking-widest text-foreground/70">
            <tr>
              <th className="px-4 py-2 text-left font-medium">Analyst</th>
              <th className="px-4 py-2 text-left font-medium">Team</th>
              <th className="px-4 py-2 text-right font-medium">Quality</th>
              <th className="px-4 py-2 text-right font-medium">Override rate</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-foreground/[0.06]">
            {rows.map((row) => (
              <tr key={row.id}>
                <td className="px-4 py-2.5 text-foreground">
                  <div>{row.fullName}</div>
                  <div className="text-[12px] text-foreground/65">{row.positionTitle}</div>
                </td>
                <td className="px-4 py-2.5 text-[13px] capitalize text-foreground/70">
                  {row.team.replace(/_/g, " ")}
                </td>
                <td
                  className={cn(
                    "px-4 py-2.5 text-right font-mono tabular-nums",
                    row.qualityScore === null
                      ? "text-foreground/55"
                      : row.qualityScore >= 0.8
                      ? "text-emerald-300"
                      : row.qualityScore >= 0.65
                      ? "text-foreground"
                      : "text-amber-800 dark:text-amber-300"
                  )}
                >
                  {row.qualityScore === null ? "—" : `${Math.round(row.qualityScore * 100)}%`}
                </td>
                <td
                  className={cn(
                    "px-4 py-2.5 text-right font-mono tabular-nums",
                    row.overrideRate === null
                      ? "text-foreground/55"
                      : row.overrideRate <= 0.1
                      ? "text-emerald-300"
                      : row.overrideRate <= 0.2
                      ? "text-foreground"
                      : "text-amber-800 dark:text-amber-300"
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
