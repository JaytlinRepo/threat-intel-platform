"use client";

import { useCallback } from "react";
import { ideRefreshEnrichmentAction } from "@/lib/ide/actions";
import type { LookupSessionWithVerdict } from "@/lib/ide/lookup-repository";

const REFRESH_LIMIT_MESSAGE =
  "Daily refresh limit reached — resets tomorrow (UTC), or upgrade to continue.";

/** Manual "Refresh enrichment" action for an open lookup tab. */
export function useLookupEnrichmentRefresh({
  refreshExhausted,
  openLookupTab,
  refreshMeta,
  refreshUsage,
  setBusy,
  setBusyKind,
  setError,
}: {
  refreshExhausted: boolean;
  openLookupTab: (session: LookupSessionWithVerdict) => void;
  refreshMeta: () => Promise<void>;
  refreshUsage: () => Promise<void>;
  setBusy: (busy: boolean) => void;
  setBusyKind: (kind: "lookup" | "bulk" | null) => void;
  setError: (message: string | null) => void;
}) {
  return useCallback(
    async (sessionId: string) => {
      if (refreshExhausted) {
        setError(REFRESH_LIMIT_MESSAGE);
        throw new Error(REFRESH_LIMIT_MESSAGE);
      }
      setBusy(true);
      setBusyKind("lookup");
      setError(null);
      try {
        const row = await ideRefreshEnrichmentAction(sessionId);
        openLookupTab(row);
        await refreshMeta();
        await refreshUsage();
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        setError(message);
        await refreshUsage();
        throw err;
      } finally {
        setBusy(false);
        setBusyKind(null);
      }
    },
    [openLookupTab, refreshExhausted, refreshMeta, refreshUsage, setBusy, setBusyKind, setError]
  );
}
