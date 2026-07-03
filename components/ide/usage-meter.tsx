"use client";

import type { UsageSummary } from "@/lib/ide/usage-math";
import { IDE_PLAN_LABEL, isUnlimited } from "@/lib/ide/plans";
import { pct } from "@/lib/utils";

function MeterBar({ label, used, limit }: { label: string; used: number; limit: number }) {
  const unlimited = isUnlimited(limit);
  const ratio = unlimited ? 0 : limit > 0 ? used / limit : 1;
  return (
    <div>
      <div className="mb-1 flex justify-between text-[12px] text-[#D6D8D8]/70">
        <span>{label}</span>
        <span>
          {used}
          {!unlimited && ` / ${limit}`}
        </span>
      </div>
      {!unlimited && (
        <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-[#D6D8D8]/80 transition-all"
            style={{ width: `${pct(Math.min(ratio, 1))}%` }}
          />
        </div>
      )}
    </div>
  );
}

export function UsageMeter({ summary }: { summary: UsageSummary }) {
  return (
    <div className="space-y-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
      <div className="flex items-center justify-between">
        <span className="text-[13px] uppercase tracking-[0.14em] text-[#D6D8D8]/55">Usage</span>
        <span className="text-[13px] font-medium">{IDE_PLAN_LABEL[summary.plan]} plan</span>
      </div>
      <MeterBar label="Lookups" used={summary.used.lookup} limit={summary.limits.lookup} />
      <MeterBar label="Briefs" used={summary.used.brief} limit={summary.limits.brief} />
      <MeterBar label="Reports" used={summary.used.report} limit={summary.limits.report} />
      <MeterBar
        label="Agent messages"
        used={summary.used.agent_message}
        limit={summary.limits.agent_message}
      />
    </div>
  );
}
