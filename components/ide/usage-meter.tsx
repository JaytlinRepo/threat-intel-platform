"use client";

import type { UsageSummary } from "@/lib/ide/usage-math";
import { isUnlimited } from "@/lib/ide/plans";
import { useLocale } from "@/components/i18n/locale-provider";
import { translatedIdePlanLabel } from "@/lib/i18n/plan-label";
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
  const { t } = useLocale();
  const unlimited = isUnlimited(limit);
  const ratio = unlimited ? 0 : limit > 0 ? used / limit : 1;
  const barRatio = unlimited ? 0 : Math.min(ratio, 1);
  const countHint = unlimited
    ? undefined
    : t("usage.countHint", { used, limit });

  return (
    <div title={countHint}>
      <div
        className={cn(
          "mb-1 flex justify-between text-[#D6D8D8]/70",
          compact ? "text-[10px]" : "text-[12px]"
        )}
      >
        <span>{label}</span>
        <span>{unlimited ? t("usage.unlimited") : pct(ratio)}</span>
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

function UsageMeterBars({ summary, compact }: { summary: UsageSummary; compact?: boolean }) {
  const { t } = useLocale();
  return (
    <div className={compact ? "space-y-2" : "space-y-3"}>
      {!compact ? (
        <div className="flex items-center justify-between">
          <span className="text-[13px] uppercase tracking-[0.14em] text-[#D6D8D8]/55">
            {t("usage.title")}
          </span>
          <span className="text-[13px] font-medium">
            {t("usage.planSuffix", { plan: translatedIdePlanLabel(t, summary.plan) })}
          </span>
        </div>
      ) : null}
      <MeterBar
        label={t("usage.usage")}
        used={summary.sharedUsed}
        limit={summary.sharedLimit}
        compact={compact}
      />
      <MeterBar
        label={t("usage.refreshes")}
        used={summary.used.manual_refresh}
        limit={summary.limits.manual_refresh}
        compact={compact}
      />
      <MeterBar
        label={t("usage.agent")}
        used={summary.agentTokensUsed}
        limit={summary.agentTokensLimit}
        compact={compact}
      />
      <MeterBar
        label={t("usage.reports")}
        used={summary.used.report}
        limit={summary.limits.report}
        compact={compact}
      />
    </div>
  );
}

export function UsageMeterCompact({ summary }: { summary: UsageSummary }) {
  return <UsageMeterBars summary={summary} compact />;
}

export function UsageMeter({ summary }: { summary: UsageSummary }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
      <UsageMeterBars summary={summary} />
    </div>
  );
}
