"use client";

import { useEffect, useState } from "react";
import { UsageMeter } from "@/components/ide/usage-meter";
import { ideUsageSummaryAction } from "@/lib/ide/actions";
import type { UsageSummary } from "@/lib/ide/usage-math";
import { IDE_PLAN_LABEL, IDE_PLAN_LIMITS } from "@/lib/ide/plans";
import { BRAND_NAME, brandDemoEmail } from "@/lib/brand";

export default function IdeAccountPage() {
  const [usage, setUsage] = useState<UsageSummary | null>(null);

  useEffect(() => {
    void ideUsageSummaryAction().then(setUsage);
  }, []);

  return (
    <div className="h-full overflow-y-auto p-4 md:p-6">
      <h1 className="text-[22px] font-medium">Account</h1>
      <p className="mt-1 text-[14px] text-[#D6D8D8]/65">
        Plan usage resets monthly. All plans include full vendor enrichment.
      </p>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {usage && <UsageMeter summary={usage} />}
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
          <h2 className="text-[13px] uppercase tracking-[0.14em] text-[#D6D8D8]/55">Your plan</h2>
          <p className="mt-2 text-[20px] font-medium">
            {usage ? IDE_PLAN_LABEL[usage.plan] : "—"}
          </p>
          <ul className="mt-4 space-y-2 text-[13px] text-[#D6D8D8]/70">
            <li>
              Free — {IDE_PLAN_LIMITS.free.lookups} lookups/mo, compare, 7-day history
            </li>
            <li>
              Pro — {IDE_PLAN_LIMITS.pro.lookups} lookups/mo, bulk paste, 90-day history
            </li>
            <li>
              Max — {IDE_PLAN_LIMITS.max.lookups.toLocaleString()} lookups/mo, unlimited briefs &
              reports
            </li>
          </ul>
          <p className="mt-4 text-[12px] text-[#D6D8D8]/50">
            Need a different tier? Change plans at signup anytime before billing goes live, or{" "}
            <a href={`mailto:${brandDemoEmail()}`} className="underline hover:text-[#D6D8D8]/65">
              contact us
            </a>{" "}
            to upgrade.
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
          <h2 className="text-[13px] uppercase tracking-[0.14em] text-[#D6D8D8]/55">Enterprise</h2>
          <p className="mt-2 text-[14px] text-[#D6D8D8]/70">
            {BRAND_NAME} for security teams — cases, integrations, disposition loops, and dedicated
            tenant isolation — is provisioned by our sales team.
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
