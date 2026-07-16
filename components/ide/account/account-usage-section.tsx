"use client";

import { Loader2 } from "lucide-react";
import { UsageMeter } from "@/components/ide/usage-meter";
import { PlanUpgradePanel } from "@/components/ide/plan-upgrade-panel";
import { useLocale } from "@/components/i18n/locale-provider";
import type { UsageSummary } from "@/lib/ide/usage-math";

export type UsageState =
  | { kind: "loading" }
  | { kind: "loaded"; summary: UsageSummary }
  | { kind: "unavailable" }
  | { kind: "error"; message: string };

export function AccountUsageSection({
  usage,
  onRefresh,
}: {
  usage: UsageState;
  onRefresh: () => void;
}) {
  const { t } = useLocale();

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {usage.kind === "loading" && (
        <div className="flex items-center gap-2 rounded-xl border border-foreground/10 bg-foreground/[0.03] p-4 text-[14px] text-foreground/70 lg:col-span-2">
          <Loader2 className="h-4 w-4 animate-spin text-foreground/55" />
          {t("account.loadingUsage")}
        </div>
      )}
      {usage.kind === "error" && (
        <div className="rounded-xl border border-red-400/20 bg-red-500/[0.06] p-4 lg:col-span-2">
          <h2 className="text-[13px] uppercase tracking-[0.14em] text-red-800 dark:text-red-100/80">
            {t("account.usageUnavailableTitle")}
          </h2>
          <p className="mt-2 text-[14px] text-foreground/70">
            {t("account.usageError", { message: usage.message })}
          </p>
          <button
            type="button"
            onClick={onRefresh}
            className="mt-4 inline-flex rounded-md border border-foreground/15 px-3 py-1.5 text-[13px] hover:border-foreground/30"
          >
            {t("account.retry")}
          </button>
        </div>
      )}
      {usage.kind === "unavailable" && (
        <div className="rounded-xl border border-foreground/10 bg-foreground/[0.03] p-4 lg:col-span-2">
          <h2 className="text-[13px] uppercase tracking-[0.14em] text-foreground/55">
            {t("account.planUsageTitle")}
          </h2>
          <p className="mt-2 text-[14px] text-foreground/70">{t("account.planUsageUnavailable")}</p>
        </div>
      )}
      {usage.kind === "loaded" && (
        <>
          <UsageMeter summary={usage.summary} />
          <PlanUpgradePanel currentPlan={usage.summary.plan} onChanged={onRefresh} />
        </>
      )}
    </div>
  );
}
