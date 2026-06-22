"use client";

import { IndicatorVendorIntelligence } from "@/components/indicators/indicator-vendor-intelligence";
import { Button } from "@/components/ui/button";
import type { IndicatorEnrichmentState } from "@/lib/enrichment/use-indicator-enrichment";
import { hasVendorDisplayData } from "@/lib/enrichment/vendor-display";
import { virustotalContextFromEnrichment } from "@/lib/enrichment/virustotal-display";
import { abuseipdbContextFromEnrichment } from "@/lib/enrichment/abuseipdb-display";
import type { Indicator } from "@/lib/types";
import { useStore } from "@/lib/store";
import { RefreshCw } from "lucide-react";

export function IndicatorEnrichmentSection({
  indicator,
  enrichment,
  virustotalContext,
  abuseipdbContext,
}: {
  indicator: Indicator;
  enrichment: IndicatorEnrichmentState;
  virustotalContext?: ReturnType<typeof virustotalContextFromEnrichment>;
  abuseipdbContext?: ReturnType<typeof abuseipdbContextFromEnrichment>;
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
    autoLoadError,
    refresh,
  } = enrichment;

  const liveVtContext =
    virustotalContext ?? virustotalContextFromEnrichment(lastResult, indicators);
  const liveAbuseIPDBContext =
    abuseipdbContext ??
    (indicator.type === "ip" ? abuseipdbContextFromEnrichment(lastResult) : null);

  const hasVendorData = hasVendorDisplayData({
    enrichment: lastResult,
    virustotalContext: liveVtContext,
    abuseipdbContext: liveAbuseIPDBContext,
  });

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
          {enrichment.skipAutoEnrichment
            ? "Vendor enrichment on file is current — it refreshes automatically when older than a week on open."
            : enrichment.hasStoredEnrichment
              ? "Vendor data is stale — refreshing from sources. Manual refresh pulls live APIs once per day."
              : "Vendor intelligence loads when you open an indicator. Stale data (older than a week) refreshes automatically."}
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

      {autoLoadError && (
        <p className="text-[12px] text-amber-200/80">
          Live refresh failed — showing vendor data on file. {autoLoadError}
        </p>
      )}

      {refreshError && (
        <p className="text-[12px] text-amber-200/80">{refreshError}</p>
      )}

      <IndicatorVendorIntelligence
        enrichment={lastResult}
        loading={loading}
        virustotalContext={liveVtContext}
        abuseipdbContext={liveAbuseIPDBContext}
        footer={
          hasVendorData && lastResult
            ? lastResult.fromVendorLibrary
              ? "Vendor intelligence on file — use Refresh for a live update."
              : enrichment.hasStoredEnrichment && lastResult.durationMs === 0
                ? "Vendor enrichment on file — use Refresh from sources for a live update."
                : `Enrichment took ${lastResult.durationMs}ms · ${
                    lastAttached != null
                      ? `${lastAttached} new claim${lastAttached === 1 ? "" : "s"} added to evidence trail`
                      : `${lastResult.claims.length} claim${lastResult.claims.length === 1 ? "" : "s"} returned`
                  }`
            : undefined
        }
      />
    </div>
  );
}
