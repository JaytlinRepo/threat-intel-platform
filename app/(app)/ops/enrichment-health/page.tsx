"use client";

import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { getEnrichmentHealthAction } from "@/lib/enrichment/health-actions";
import type { EnrichmentHealthSnapshot } from "@/lib/enrichment/enrichment-health";
import { relativeTime } from "@/lib/utils";
import { Activity, Database, Shield } from "lucide-react";

export default function EnrichmentHealthPage() {
  const user = useStore((s) => s.users.find((u) => u.id === s.currentUserId)!);
  const [snapshot, setSnapshot] = useState<EnrichmentHealthSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void getEnrichmentHealthAction({ userId: user.id })
      .then(setSnapshot)
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, [user.id]);

  return (
    <div className="space-y-6">
      <header>
        <h2 className="text-[18px] font-medium tracking-tight text-[#D6D8D8]">
          Enrichment health
        </h2>
        <p className="mt-1 max-w-2xl text-[15px] text-[#D6D8D8]/70">
          ThreatGrid-owned vendor enrichment — API keys, shared library, and quota signals. Visible
          only to the application owner, not customer tenant admins.
        </p>
      </header>

      {error && (
        <p className="rounded-md border border-red-300/30 bg-red-300/5 px-4 py-3 text-[14px] text-red-200">
          {error}
        </p>
      )}

      {snapshot && (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard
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
            <StatCard
              icon={Activity}
              label="Request coalescing"
              value="On"
              detail="Concurrent lookups share one in-flight vendor call"
            />
            <StatCard
              icon={Shield}
              label="Configured vendors"
              value={`${snapshot.kinds.filter((k) => k.configured).length} / ${snapshot.kinds.length}`}
              detail="Platform env keys on this deployment"
            />
          </div>

          <div className="overflow-hidden rounded-xl border border-white/10 bg-card">
            <div className="grid grid-cols-[1.2fr_0.6fr_0.8fr_0.8fr_0.8fr] gap-3 border-b border-white/10 bg-white/[0.03] px-5 py-3 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
              <div>Vendor</div>
              <div>Key</div>
              <div>Cache</div>
              <div>Expiring 24h</div>
              <div>Last quota</div>
            </div>
            <ul className="divide-y divide-white/[0.06]">
              {snapshot.kinds.map((row) => (
                <li
                  key={row.kind}
                  className="grid grid-cols-[1.2fr_0.6fr_0.8fr_0.8fr_0.8fr] gap-3 items-center px-5 py-3 text-[14px]"
                >
                  <span className="font-medium text-[#D6D8D8]">{row.displayName}</span>
                  <StatusPill ok={row.configured} label={row.configured ? "Set" : "Missing"} />
                  <span className="tabular-nums text-[#D6D8D8]/80">{row.cacheEntries}</span>
                  <span className="tabular-nums text-[#D6D8D8]/80">{row.expiringWithin24h}</span>
                  <span className="text-[13px] text-[#D6D8D8]/70">
                    {row.latestQuotaUsedPct != null
                      ? `${Math.round(row.latestQuotaUsedPct * 100)}%`
                      : "—"}
                    {row.lastFetchedAt && (
                      <span className="block text-[12px] text-[#D6D8D8]/55">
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

function StatCard({
  icon: Icon,
  label,
  value,
  detail,
}: {
  icon: typeof Database;
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <div className="rounded-xl border border-white/10 bg-card p-4">
      <div className="flex items-center gap-2 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/65">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </div>
      <div className="mt-2 text-[22px] font-medium tabular-nums text-[#D6D8D8]">{value}</div>
      <p className="mt-1 text-[13px] text-[#D6D8D8]/65">{detail}</p>
    </div>
  );
}

function StatusPill({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span
      className={
        "inline-flex w-fit rounded-full border px-2 py-0.5 text-[12px] " +
        (ok
          ? "border-emerald-300/30 text-emerald-200"
          : "border-amber-300/30 text-amber-200")
      }
    >
      {label}
    </span>
  );
}
