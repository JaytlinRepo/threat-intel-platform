"use client";

import { useEffect, useState } from "react";
import { useCurrentUser } from "@/components/ops/use-current-user";
import {
  OpsBoolStatusPill,
  OpsErrorBanner,
  OpsPageHeader,
  OpsStatCard,
} from "@/components/ops/ops-detail-shared";
import { getEnrichmentHealthAction } from "@/lib/enrichment/health-actions";
import type { EnrichmentHealthSnapshot } from "@/lib/enrichment/enrichment-health";
import { relativeTime } from "@/lib/utils";
import { Activity, Database, Shield } from "lucide-react";
import { BRAND_NAME } from "@/lib/brand";

export default function EnrichmentHealthPage() {
  const user = useCurrentUser();
  const [snapshot, setSnapshot] = useState<EnrichmentHealthSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    void getEnrichmentHealthAction({ userId: user.id })
      .then(setSnapshot)
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, [user]);

  if (!user) {
    return (
      <div className="flex min-h-[30vh] items-center justify-center text-[14px] text-foreground/70">
        Loading…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <OpsPageHeader
        title="Enrichment health"
        description={`${BRAND_NAME}-owned vendor enrichment — API keys, shared library, and quota signals. Visible only to the application owner, not customer tenant admins.`}
      />

      {error && <OpsErrorBanner message={error} />}

      {snapshot && (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <OpsStatCard
              icon={Database}
              label="Shared library"
              value={
                snapshot.backend === "active"
                  ? `${snapshot.totalCacheEntries} entries`
                  : "Cache off"
              }
              detail={
                snapshot.backend === "active"
                  ? `View-driven refresh after ${snapshot.refreshPolicyDays}d`
                  : "Set DATABASE_URL to enable"
              }
            />
            <OpsStatCard
              icon={Activity}
              label="Request coalescing"
              value="On"
              detail="Concurrent lookups share one in-flight vendor call"
            />
            <OpsStatCard
              icon={Shield}
              label="Configured vendors"
              value={`${snapshot.kinds.filter((k) => k.configured).length} / ${snapshot.kinds.length}`}
              detail="Platform env keys on this deployment"
            />
          </div>

          <div className="overflow-hidden rounded-xl border border-foreground/10 bg-card">
            <div className="grid grid-cols-[1.2fr_0.6fr_0.8fr_0.8fr_0.8fr] gap-3 border-b border-foreground/10 bg-foreground/[0.03] px-5 py-3 text-[12px] uppercase tracking-[0.18em] text-foreground/70">
              <div>Vendor</div>
              <div>Key</div>
              <div>Cache</div>
              <div>Expiring 24h</div>
              <div>Last quota</div>
            </div>
            <ul className="divide-y divide-foreground/[0.06]">
              {snapshot.kinds.map((row) => (
                <li
                  key={row.kind}
                  className="grid grid-cols-[1.2fr_0.6fr_0.8fr_0.8fr_0.8fr] gap-3 items-center px-5 py-3 text-[14px]"
                >
                  <span className="font-medium text-foreground">{row.displayName}</span>
                  <OpsBoolStatusPill ok={row.configured} label={row.configured ? "Set" : "Missing"} />
                  <span className="tabular-nums text-foreground/80">{row.cacheEntries}</span>
                  <span className="tabular-nums text-foreground/80">{row.expiringWithin24h}</span>
                  <span className="text-[13px] text-foreground/70">
                    {row.latestQuotaUsedPct != null
                      ? `${Math.round(row.latestQuotaUsedPct * 100)}%`
                      : "—"}
                    {row.lastFetchedAt && (
                      <span className="block text-[12px] text-foreground/55">
                        {relativeTime(row.lastFetchedAt)}
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
