"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AccountUsageSection,
  type UsageState,
} from "@/components/ide/account/account-usage-section";
import { ideUsageSummaryAction } from "@/lib/ide/actions";

function AccountUsageContent() {
  const searchParams = useSearchParams();
  const billingNotice =
    searchParams.get("billing") === "success"
      ? "Payment received — your plan will update shortly."
      : searchParams.get("billing") === "canceled"
        ? "Checkout canceled — your plan was not changed."
        : null;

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
    <div className="space-y-4">
      {billingNotice && (
        <p className="rounded-xl border border-emerald-400/20 bg-emerald-500/[0.06] px-4 py-3 text-[14px] text-emerald-100/90">
          {billingNotice}
        </p>
      )}
      <AccountUsageSection usage={usage} onRefresh={refreshUsage} />
    </div>
  );
}

export default function AccountUsagePage() {
  return (
    <Suspense
      fallback={
        <AccountUsageSection usage={{ kind: "loading" }} onRefresh={() => undefined} />
      }
    >
      <AccountUsageContent />
    </Suspense>
  );
}
