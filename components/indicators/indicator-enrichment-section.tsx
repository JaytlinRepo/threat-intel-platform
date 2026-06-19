"use client";

import { SourceResourcesView } from "@/components/enrichment/source-resources-view";
import { VirusTotalIndicatorContextSection } from "@/components/indicators/virustotal-indicator-context-section";
import { AbuseIPDBIndicatorContextSection } from "@/components/indicators/abuseipdb-indicator-context-section";
import { Button } from "@/components/ui/button";
import type { IndicatorEnrichmentState } from "@/lib/enrichment/use-indicator-enrichment";
import { virustotalContextFromEnrichment } from "@/lib/enrichment/virustotal-display";
import { abuseipdbContextFromEnrichment } from "@/lib/enrichment/abuseipdb-display";
import type { Indicator } from "@/lib/types";
import { useStore } from "@/lib/store";
import { RefreshCw } from "lucide-react";

export function IndicatorEnrichmentSection({
  indicator,
  enrichment,
}: {
  indicator: Indicator;
  enrichment: IndicatorEnrichmentState;
}) {
  const indicators = useStore((s) => s.indicators);
  const {
    kinds,
    loading,
    lastResult,
    lastAttached,
    canRefresh,
    nextRefreshAt,
    refreshError,
    refresh,
  } = enrichment;

  const liveVtContext = virustotalContextFromEnrichment(lastResult, indicators);
  const liveAbuseIPDBContext =
    indicator.type === "ip" ? abuseipdbContextFromEnrichment(lastResult) : null;

  if (kinds.length === 0) {
    return (
      <p className="text-[13px] text-[#D6D8D8]/55">
        No configured enrichment sources support {indicator.type} indicators yet.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] text-[#D6D8D8]/65">
          Vendor context loads automatically when you open this indicator. Manual refresh
          pulls live vendor APIs once per day.
        </p>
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
        <p className="text-[12px] text-[#D6D8D8]/50">
          Manual refresh available again {nextRefreshAt.toLocaleString()}.
        </p>
      )}

      {refreshError && (
        <p className="text-[12px] text-amber-200/80">{refreshError}</p>
      )}

      <SourceResourcesView
        enrichment={lastResult}
        loading={loading}
        footer={
          lastResult
            ? `Enrichment took ${lastResult.durationMs}ms · ${
                lastAttached != null
                  ? `${lastAttached} new claim${lastAttached === 1 ? "" : "s"} added to evidence trail`
                  : `${lastResult.claims.length} claim${lastResult.claims.length === 1 ? "" : "s"} returned`
              }`
            : "Loading vendor context…"
        }
      />

      {liveVtContext && (
        <div className="rounded-md border border-white/10 bg-white/[0.02] p-4">
          <VirusTotalIndicatorContextSection context={liveVtContext} variant="compact" />
        </div>
      )}

      {liveAbuseIPDBContext && (
        <div className="rounded-md border border-white/10 bg-white/[0.02] p-4">
          <AbuseIPDBIndicatorContextSection context={liveAbuseIPDBContext} variant="compact" />
        </div>
      )}
    </div>
  );
}
