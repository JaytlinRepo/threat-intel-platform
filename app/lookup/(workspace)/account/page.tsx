"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Loader2 } from "lucide-react";
import { UsageMeter } from "@/components/ide/usage-meter";
import { PlanUpgradePanel } from "@/components/ide/plan-upgrade-panel";
import { LanguageSetting } from "@/components/i18n/language-setting";
import { useLocale } from "@/components/i18n/locale-provider";
import { ideUsageSummaryAction } from "@/lib/ide/actions";
import type { UsageSummary } from "@/lib/ide/usage-math";
import { BRAND_NAME, brandDemoEmail } from "@/lib/brand";
import { LOOKUP_HOME_PATH } from "@/lib/lookup-product";

type UsageState =
  | { kind: "loading" }
  | { kind: "loaded"; summary: UsageSummary }
  | { kind: "unavailable" }
  | { kind: "error"; message: string };

export default function IdeAccountPage() {
  const { t } = useLocale();
  const [usage, setUsage] = useState<UsageState>({ kind: "loading" });

  const refreshUsage = useCallback(() => {
    setUsage({ kind: "loading" });
    ideUsageSummaryAction()
      .then((summary) =>
        setUsage(summary ? { kind: "loaded", summary } : { kind: "unavailable" })
      )
      .catch((err) =>
        setUsage({
          kind: "error",
          message: err instanceof Error ? err.message : String(err),
        })
      );
  }, []);

  useEffect(() => {
    refreshUsage();
  }, [refreshUsage]);

  return (
    <div className="h-full overflow-y-auto p-4 md:p-6">
      <Link
        href={LOOKUP_HOME_PATH}
        className="mb-4 inline-flex items-center gap-1.5 rounded-md px-1 py-1 text-[13px] text-[#D6D8D8]/70 transition-colors hover:bg-white/[0.06] hover:text-[#D6D8D8]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        {t("account.backToLookup")}
      </Link>
      <h1 className="text-[22px] font-medium">{t("account.title")}</h1>
      <p className="mt-1 text-[14px] text-[#D6D8D8]/65">{t("account.usageIntro")}</p>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {usage.kind === "loading" && (
          <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-[14px] text-[#D6D8D8]/70">
            <Loader2 className="h-4 w-4 animate-spin text-[#D6D8D8]/55" />
            {t("account.loadingUsage")}
          </div>
        )}
        {usage.kind === "error" && (
          <div className="rounded-xl border border-red-400/20 bg-red-500/[0.06] p-4">
            <h2 className="text-[13px] uppercase tracking-[0.14em] text-red-100/80">
              {t("account.usageUnavailableTitle")}
            </h2>
            <p className="mt-2 text-[14px] text-[#D6D8D8]/70">
              {t("account.usageError", { message: usage.message })}
            </p>
            <button
              type="button"
              onClick={refreshUsage}
              className="mt-4 inline-flex rounded-md border border-white/15 px-3 py-1.5 text-[13px] hover:border-white/30"
            >
              {t("account.retry")}
            </button>
          </div>
        )}
        {usage.kind === "unavailable" && (
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <h2 className="text-[13px] uppercase tracking-[0.14em] text-[#D6D8D8]/55">
              {t("account.planUsageTitle")}
            </h2>
            <p className="mt-2 text-[14px] text-[#D6D8D8]/70">{t("account.planUsageUnavailable")}</p>
          </div>
        )}
        {usage.kind === "loaded" && <UsageMeter summary={usage.summary} />}
        {usage.kind === "loaded" && (
          <PlanUpgradePanel currentPlan={usage.summary.plan} onChanged={refreshUsage} />
        )}
        <div
          id="language"
          className="scroll-mt-6 rounded-xl border border-white/10 bg-white/[0.03] p-4"
        >
          <LanguageSetting />
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
          <h2 className="text-[13px] uppercase tracking-[0.14em] text-[#D6D8D8]/55">
            {t("account.enterpriseTitle")}
          </h2>
          <p className="mt-2 text-[14px] text-[#D6D8D8]/70">
            {t("account.enterpriseBody", { brand: BRAND_NAME })}
          </p>
          <a
            href={`mailto:${brandDemoEmail()}`}
            className="mt-4 inline-flex text-[13px] underline hover:text-[#D6D8D8]"
          >
            {t("account.contactSales")}
          </a>
        </div>
      </div>
    </div>
  );
}
