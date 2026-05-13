"use client";
import { useStore } from "@/lib/store";
import { Badge } from "@/components/ui/badge";
import { ROLE_LABEL, ROLE_SUMMARY } from "@/lib/rbac";

export default function ProfileIndex() {
  const user = useStore((s) => s.users.find((u) => u.id === s.currentUserId)!);
  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-white/10 bg-card p-6">
        <div className="text-[10px] uppercase tracking-[0.18em] text-[#D6D8D8]/55">Identity</div>
        <h2 className="mt-1 text-[18px] font-medium text-[#D6D8D8]">{user.fullName}</h2>
        <div className="mt-1 text-[13px] text-[#D6D8D8]/55">{user.email}</div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="text-[10px] uppercase tracking-widest">
            {ROLE_LABEL[user.role]}
          </Badge>
          <span className="text-[12px] text-[#D6D8D8]/55">{user.team}</span>
        </div>
        <p className="mt-3 text-[12px] leading-relaxed text-[#D6D8D8]/65">
          {ROLE_SUMMARY[user.role]}
        </p>
      </div>

      {user.qualityScore !== undefined && (
        <div className="rounded-xl border border-white/10 bg-card p-6">
          <div className="text-[10px] uppercase tracking-[0.18em] text-[#D6D8D8]/55">
            Submission quality (§6.6)
          </div>
          <div className="mt-3 grid grid-cols-2 gap-6">
            <div>
              <div className="text-[11px] text-[#D6D8D8]/55">Quality score</div>
              <div className="mt-1 font-mono text-[24px] tabular-nums text-[#D6D8D8]">
                {Math.round(user.qualityScore * 100)}%
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#D6D8D8]/55">Override rate</div>
              <div className="mt-1 font-mono text-[24px] tabular-nums text-[#D6D8D8]">
                {Math.round((user.overrideRate ?? 0) * 100)}%
              </div>
            </div>
          </div>
          <p className="mt-4 text-[11px] text-[#D6D8D8]/55">
            Visible to your CTI lead. Not gamified — a management surface, not a leaderboard.
          </p>
        </div>
      )}
    </div>
  );
}
