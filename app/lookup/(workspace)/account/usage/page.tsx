"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AccountUsageSection,
  type UsageState,
} from "@/components/ide/account/account-usage-section";
import { ideUsageSummaryAction } from "@/lib/ide/actions";

export default function AccountUsagePage() {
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

  return <AccountUsageSection usage={usage} onRefresh={refreshUsage} />;
}
