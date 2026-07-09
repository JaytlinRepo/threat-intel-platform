"use client";

import type { UsageSummary } from "@/lib/ide/usage-math";
import { IDE_PLAN_LABEL, isUnlimited } from "@/lib/ide/plans";
import { cn, pct } from "@/lib/utils";

function MeterBar({
  label,
  used,
  limit,
  compact = false,
}: {
  label: string;
  used: number;
  limit: number;
  compact?: boolean;
}) {
  const unlimited = isUnlimited(limit);
  const ratio = unlimited ? 0 : limit > 0 ? used / limit : 1;
  const barRatio = unlimited ? 0 : Math.min(ratio, 1);
  const countHint = unlimited ? undefined : `${used} of ${limit} used`;

  return (
    <div title={countHint}>
      <div
        className={cn(
          "mb-1 flex justify-between text-[#D6D8D8]/70",
          compact ? "text-[10px]" : "text-[12px]"
        )}
      >
        <span>{label}</span>
        <span>{unlimited ? "Unlimited" : pct(ratio)}</span>
      </div>
      {!unlimited && (
        <div
          className={cn(
            "overflow-hidden rounded-full bg-white/10",
            compact ? "h-1" : "h-1.5"
          )}
        >
          <div
            className="h-full rounded-full bg-[#D6D8D8]/80 transition-all"
            style={{ width: pct(barRatio) }}
          />
        </div>
      )}
    </div>
  );
}

export function UsageMeterCompact({ summary }: { summary: UsageSummary }) {
  return (
    <div className="space-y-2">
      <MeterBar label="Lookups" used={summary.used.lookup} limit={summary.limits.lookup} compact />
      <MeterBar label="Reports" used={summary.used.report} limit={summary.limits.report} compact />
      <MeterBar
        label="Agent messages"
        used={summary.used.agent_message}
        limit={summary.limits.agent_message}
        compact
      />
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
      <MeterBar label="Reports" used={summary.used.report} limit={summary.limits.report} />
      <MeterBar
        label="Agent messages"
        used={summary.used.agent_message}
        limit={summary.limits.agent_message}
      />
    </div>
  );
}
