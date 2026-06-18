"use client";

import { useEffect, useState } from "react";
import { getEnrichmentSourceStatusAction } from "@/lib/enrichment/actions";
import type { EnrichmentSourceStatus } from "@/lib/enrichment/actions";
import { applicableEnrichmentKinds } from "@/lib/enrichment/orchestrator";
import { useStore } from "@/lib/store";
import type { IndicatorType } from "@/lib/types";
import { CheckCircle2, Circle } from "lucide-react";

export function TenantEnrichmentStatus({
  indicatorType = "ip",
}: {
  indicatorType?: IndicatorType;
}) {
  const user = useStore((s) => s.users.find((u) => u.id === s.currentUserId)!);
  const [statuses, setStatuses] = useState<EnrichmentSourceStatus[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void getEnrichmentSourceStatusAction({ role: user.role, indicatorType })
      .then((rows) => {
        if (!cancelled) setStatuses(rows);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user.role, indicatorType]);

  const kinds = applicableEnrichmentKinds(indicatorType);

  if (kinds.length === 0) {
    return (
      <p className="text-[13px] text-[#D6D8D8]/55">
        No enrichment sources apply to this indicator type.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-[13px] text-[#D6D8D8]/65">
        Vendor credentials are stored server-side (deployment env or admin-configured secrets).
        Analysts never paste API keys into the browser.
      </p>
      {loading ? (
        <p className="text-[13px] text-[#D6D8D8]/55">Checking configured sources…</p>
      ) : (
        <ul className="divide-y divide-white/[0.06] rounded-xl border border-white/10 bg-card">
          {statuses.map((s) => (
            <li
              key={s.kind}
              className="flex items-center justify-between gap-3 px-4 py-3 text-[14px]"
            >
              <span className="text-[#D6D8D8]">{s.displayName}</span>
              {s.configured ? (
                <span className="inline-flex items-center gap-1.5 text-[12px] text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Configured
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-[12px] text-[#D6D8D8]/55">
                  <Circle className="h-3.5 w-3.5" />
                  Not configured
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
