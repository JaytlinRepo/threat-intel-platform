"use client";

import { useCallback, useEffect, useState } from "react";
import { UsageMeter } from "@/components/ide/usage-meter";
import { PlanUpgradePanel } from "@/components/ide/plan-upgrade-panel";
import { ideUsageSummaryAction } from "@/lib/ide/actions";
import type { UsageSummary } from "@/lib/ide/usage-math";
import { BRAND_NAME, brandDemoEmail } from "@/lib/brand";

export default function IdeAccountPage() {
  const [usage, setUsage] = useState<UsageSummary | null>(null);

  const refreshUsage = useCallback(() => {
    void ideUsageSummaryAction().then(setUsage);
  }, []);

  useEffect(() => {
    refreshUsage();
  }, [refreshUsage]);

  return (
    <div className="h-full overflow-y-auto p-4 md:p-6">
      <h1 className="text-[22px] font-medium">Account</h1>
      <p className="mt-1 text-[14px] text-[#D6D8D8]/65">
        Plan usage resets monthly. All plans include full vendor enrichment.
      </p>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {usage && <UsageMeter summary={usage} />}
        {usage && (
          <PlanUpgradePanel currentPlan={usage.plan} onChanged={refreshUsage} />
        )}
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
          <h2 className="text-[13px] uppercase tracking-[0.14em] text-[#D6D8D8]/55">Enterprise</h2>
          <p className="mt-2 text-[14px] text-[#D6D8D8]/70">
            {BRAND_NAME} for security teams — cases, integrations, disposition loops, and dedicated
            tenant isolation — is a separate product. Your Lookup account does not convert; your
            organization provisions a new enterprise tenant through our sales team.
          </p>
          <a
            href={`mailto:${brandDemoEmail()}`}
            className="mt-4 inline-flex text-[13px] underline hover:text-[#D6D8D8]"
          >
            Contact sales
          </a>
        </div>
      </div>
    </div>
  );
}
