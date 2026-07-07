"use client";

import { useMemo } from "react";
import { buildDeferredEnrichmentCoverage } from "@/lib/enrichment/enrichment-coverage";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { IndicatorType } from "@/lib/types";
import { Clock } from "lucide-react";

export function EnrichmentCoveragePanel({
  indicatorType,
  enrichment,
}: {
  indicatorType: IndicatorType;
  enrichment: EnrichmentResult | null | undefined;
}) {
  const deferred = useMemo(
    () => buildDeferredEnrichmentCoverage({ indicatorType, enrichment }),
    [indicatorType, enrichment]
  );

  if (deferred.length === 0) return null;

  return (
    <div className="rounded-md border border-dashed border-white/15 bg-white/[0.02] px-3 py-3">
      <div className="flex items-center gap-2 text-[12px] uppercase tracking-[0.14em] text-[#D6D8D8]/55">
        <Clock className="h-3.5 w-3.5" />
        Not queried in standard lookup
      </div>
      <ul className="mt-2.5 space-y-2">
        {deferred.map((row) => (
          <li key={row.kind} className="text-[13px] leading-relaxed">
            <span className="font-medium text-[#D6D8D8]/85">{row.displayName}</span>
            {row.vendor && (
              <span className="text-[#D6D8D8]/50"> · {row.vendor}</span>
            )}
            <p className="mt-0.5 text-[12px] text-[#D6D8D8]/60">{row.message}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
