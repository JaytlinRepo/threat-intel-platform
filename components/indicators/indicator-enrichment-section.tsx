"use client";

import { useState } from "react";
import { SourceResourcesView } from "@/components/enrichment/source-resources-view";
import { VirusTotalIndicatorContextSection } from "@/components/indicators/virustotal-indicator-context-section";
import { Button } from "@/components/ui/button";
import { enrichIndicatorAction } from "@/lib/enrichment/actions";
import { applicableEnrichmentKinds } from "@/lib/enrichment/orchestrator";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import { useStore } from "@/lib/store";
import { virustotalContextFromEnrichment } from "@/lib/enrichment/virustotal-display";
import type { Indicator } from "@/lib/types";
import { can } from "@/lib/rbac";
import { RefreshCw } from "lucide-react";

export function IndicatorEnrichmentSection({ indicator }: { indicator: Indicator }) {
  const user = useStore((s) => s.users.find((u) => u.id === s.currentUserId)!);
  const indicators = useStore((s) => s.indicators);
  const applyIndicatorEnrichment = useStore((s) => s.applyIndicatorEnrichment);

  const [loading, setLoading] = useState(false);
  const [lastResult, setLastResult] = useState<EnrichmentResult | null>(null);
  const [lastAttached, setLastAttached] = useState<number | null>(null);

  const kinds = applicableEnrichmentKinds(indicator.type);
  const canRefresh = can(user.role, "evidence.add");
  const liveVtContext = virustotalContextFromEnrichment(lastResult, indicators);

  async function onRefresh() {
    setLoading(true);
    try {
      const result = await enrichIndicatorAction({
        role: user.role,
        indicatorType: indicator.type,
        indicatorValue: indicator.value,
      });
      setLastResult(result);
      const { evidenceCreated } = applyIndicatorEnrichment(indicator.id, result);
      setLastAttached(evidenceCreated);
    } finally {
      setLoading(false);
    }
  }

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
          Query configured threat-intel sources for fresh vendor context on this record.
          Credentials are resolved server-side.
        </p>
        {canRefresh && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={() => void onRefresh()}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh from sources
          </Button>
        )}
      </div>

      {!canRefresh && (
        <p className="text-[12px] text-[#D6D8D8]/50">
          You need evidence.add permission to refresh vendor sources.
        </p>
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
            : canRefresh
              ? "Press refresh to query configured vendor APIs. Existing claims are not duplicated."
              : undefined
        }
      />

      {liveVtContext && (
        <div className="rounded-md border border-white/10 bg-white/[0.02] p-4">
          <VirusTotalIndicatorContextSection context={liveVtContext} variant="compact" />
        </div>
      )}
    </div>
  );
}
