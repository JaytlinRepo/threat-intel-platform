"use client";

import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useEnterpriseLookup } from "@/components/research/enterprise-lookup-provider";
import {
  canManualRefreshNow,
  nextManualRefreshAt,
} from "@/lib/enrichment/refresh-cooldown";
import { userFacingError } from "@/lib/user-facing-errors";

export function EnterpriseLookupRefresh({
  sessionId,
  lastManualEnrichmentAt,
}: {
  sessionId: string;
  lastManualEnrichmentAt: string | null;
}) {
  const lookup = useEnterpriseLookup();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canRefresh = canManualRefreshNow(lastManualEnrichmentAt);
  const nextRefreshAt = nextManualRefreshAt(lastManualEnrichmentAt);

  async function refresh() {
    if (loading || !canRefresh) return;
    setLoading(true);
    setError(null);
    try {
      await lookup.refreshSession(sessionId);
    } catch (err) {
      setError(userFacingError(err, "agent"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] text-foreground/70">
          Pull live vendor data for this personal research lookup. Does not add the
          indicator to tenant inventory.
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={loading || !canRefresh || lookup.busy}
          onClick={() => void refresh()}
          title={
            !canRefresh && nextRefreshAt
              ? `Available again ${nextRefreshAt.toLocaleString()}`
              : undefined
          }
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh from sources
        </Button>
      </div>

      {!canRefresh && nextRefreshAt && (
        <p className="text-[12px] text-foreground/50">
          Manual refresh available again {nextRefreshAt.toLocaleString()}.
        </p>
      )}

      {error && <p className="text-[12px] text-amber-900 dark:text-amber-200/80">{error}</p>}
    </div>
  );
}
