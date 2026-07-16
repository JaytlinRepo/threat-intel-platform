"use client";

import { Button } from "@/components/ui/button";
import type { IndicatorEnrichmentState } from "@/lib/enrichment/use-indicator-enrichment";
import type { Indicator } from "@/lib/types";
import { RefreshCw } from "lucide-react";

/** Refresh controls only — vendor summaries live in the intel brief above. */
export function IndicatorEnrichmentSection({
  indicator,
  enrichment,
}: {
  indicator: Indicator;
  enrichment: IndicatorEnrichmentState;
  virustotalContext?: unknown;
  abuseipdbContext?: unknown;
}) {
  const { kinds, loading, canRefresh, nextRefreshAt, refreshError, autoLoadError, refresh } =
    enrichment;

  if (kinds.length === 0) {
    return (
      <p className="text-[13px] text-foreground/55">
        No configured enrichment sources support {indicator.type} indicators yet.
      </p>
    );
  }

  return (
    <div className="space-y-3 rounded-lg border border-foreground/10 bg-foreground/[0.02] p-4">
      <div className="flex flex-wrap items-center justify-end gap-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={loading || !canRefresh}
          onClick={refresh}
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
        <p className="text-[12px] text-foreground/65">
          Manual refresh available again {nextRefreshAt.toLocaleString()}.
        </p>
      )}

      {autoLoadError && (
        <p className="text-[12px] text-amber-900 dark:text-amber-200/80">
          Live refresh failed — showing vendor data on file. {autoLoadError}
        </p>
      )}

      {refreshError && <p className="text-[12px] text-amber-900 dark:text-amber-200/80">{refreshError}</p>}

      {loading && (
        <p className="text-[13px] text-foreground/60">Querying configured sources…</p>
      )}
    </div>
  );
}
