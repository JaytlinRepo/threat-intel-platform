"use client";

import { useEffect, useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { getConnectorHealthAction } from "@/lib/ops/connector-health-actions";
import type { ConnectorHealthRow, ConnectorHealthSnapshot } from "@/lib/ops/connector-health";
import { relativeTime, cn } from "@/lib/utils";
import { Activity, CircleAlert, Link2, XCircle } from "lucide-react";

export default function ConnectorHealthPage() {
  const user = useStore((s) => s.users.find((u) => u.id === s.currentUserId)!);
  const [snapshot, setSnapshot] = useState<ConnectorHealthSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "attention">("attention");

  useEffect(() => {
    void getConnectorHealthAction({ userId: user.id })
      .then(setSnapshot)
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, [user.id]);

  const rows = useMemo(() => {
    if (!snapshot) return [];
    if (filter === "all") return snapshot.rows;
    return snapshot.rows.filter(needsAttention);
  }, [snapshot, filter]);

  return (
    <div className="space-y-6">
      <header>
        <h2 className="text-[18px] font-medium tracking-tight text-[#D6D8D8]">
          Connector health
        </h2>
        <p className="mt-1 max-w-2xl text-[15px] text-[#D6D8D8]/70">
          Environment connectors across all customer tenants — auth, sync failures, and quota.
          Operational detail for ThreatGrid administrators; not shown to tenant admins.
        </p>
      </header>

      {error && (
        <p className="rounded-md border border-red-300/30 bg-red-300/5 px-4 py-3 text-[14px] text-red-200">
          {error}
        </p>
      )}

      {snapshot?.backend === "disabled" && (
        <p className="rounded-md border border-white/10 bg-white/[0.03] px-4 py-3 text-[14px] text-[#D6D8D8]/75">
          Set <span className="font-mono">DATABASE_URL</span> to monitor live connector health across
          tenants.
        </p>
      )}

      {snapshot?.backend === "active" && (
        <>
          <div className="grid gap-4 sm:grid-cols-4">
            <StatCard icon={Link2} label="Connectors" value={String(snapshot.summary.total)} />
            <StatCard
              icon={Activity}
              label="Healthy"
              value={String(snapshot.summary.healthy)}
              tone="emerald"
            />
            <StatCard
              icon={CircleAlert}
              label="Degraded"
              value={String(snapshot.summary.degraded)}
              tone="amber"
            />
            <StatCard
              icon={XCircle}
              label="Disconnected"
              value={String(snapshot.summary.disconnected)}
              tone="red"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <FilterChip active={filter === "attention"} onClick={() => setFilter("attention")}>
              Needs attention
            </FilterChip>
            <FilterChip active={filter === "all"} onClick={() => setFilter("all")}>
              All connectors
            </FilterChip>
          </div>

          <div className="overflow-hidden rounded-xl border border-white/10 bg-card">
            <div className="grid grid-cols-[1fr_1fr_0.7fr_0.6fr_0.6fr_0.8fr] gap-3 border-b border-white/10 bg-white/[0.03] px-5 py-3 text-[11px] uppercase tracking-[0.16em] text-[#D6D8D8]/70">
              <div>Tenant / connector</div>
              <div>Status</div>
              <div>Last sync</div>
              <div>Push 24h</div>
              <div>Errors 24h</div>
              <div>Last error</div>
            </div>
            <ul className="divide-y divide-white/[0.06]">
              {rows.length === 0 && (
                <li className="px-5 py-8 text-[14px] text-[#D6D8D8]/70">
                  {filter === "attention"
                    ? "No connectors need attention right now."
                    : "No customer environment connectors configured."}
                </li>
              )}
              {rows.map((row) => (
                <ConnectorRow key={`${row.tenantId}-${row.integrationId}`} row={row} />
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}

function needsAttention(row: ConnectorHealthRow): boolean {
  return (
    !row.authConfigured ||
    row.status === "degraded" ||
    row.status === "disconnected" ||
    row.errorCount24h > 0 ||
    row.lastSyncOutcome === "failure"
  );
}

function ConnectorRow({ row }: { row: ConnectorHealthRow }) {
  return (
    <li className="grid grid-cols-[1fr_1fr_0.7fr_0.6fr_0.6fr_0.8fr] gap-3 px-5 py-3 text-[13px] items-center">
      <div className="min-w-0">
        <div className="truncate font-medium text-[#D6D8D8]">{row.tenantName}</div>
        <div className="truncate text-[#D6D8D8]/65">
          {row.displayName} · <span className="font-mono text-[12px]">{row.kind}</span>
        </div>
      </div>
      <div>
        <OpsStatusPill status={row.status} authConfigured={row.authConfigured} />
      </div>
      <div className="text-[#D6D8D8]/75">
        {row.lastSyncAt ? relativeTime(row.lastSyncAt) : "—"}
      </div>
      <div className="font-mono tabular-nums text-[#D6D8D8]">{row.pushCount24h}</div>
      <div
        className={cn(
          "font-mono tabular-nums",
          row.errorCount24h > 0 ? "text-amber-300" : "text-[#D6D8D8]/70"
        )}
      >
        {row.errorCount24h}
      </div>
      <div className="truncate text-[#D6D8D8]/65" title={row.lastSyncError}>
        {row.lastSyncError ?? "—"}
      </div>
    </li>
  );
}

function OpsStatusPill({
  status,
  authConfigured,
}: {
  status: ConnectorHealthRow["status"];
  authConfigured: boolean;
}) {
  if (!authConfigured) {
    return (
      <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[11px] uppercase tracking-widest text-amber-300">
        Setup needed
      </span>
    );
  }
  const map: Record<string, string> = {
    healthy: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
    degraded: "border-amber-400/30 bg-amber-400/10 text-amber-300",
    disconnected: "border-red-400/30 bg-red-400/10 text-red-300",
    paused: "border-white/15 bg-white/[0.04] text-[#D6D8D8]/70",
    never_configured: "border-white/10 text-[#D6D8D8]/65",
  };
  return (
    <span
      className={cn(
        "rounded-full border px-2 py-0.5 text-[11px] uppercase tracking-widest",
        map[status] ?? map.never_configured
      )}
    >
      {status.replace(/_/g, " ")}
    </span>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  tone = "default",
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  tone?: "default" | "emerald" | "amber" | "red";
}) {
  const toneCls =
    tone === "emerald"
      ? "text-emerald-300"
      : tone === "amber"
        ? "text-amber-300"
        : tone === "red"
          ? "text-red-300"
          : "text-[#D6D8D8]";
  return (
    <div className="rounded-xl border border-white/10 bg-card p-4">
      <div className="flex items-center gap-2 text-[12px] uppercase tracking-[0.16em] text-[#D6D8D8]/65">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </div>
      <div className={cn("mt-2 font-mono text-[24px] font-semibold tabular-nums", toneCls)}>
        {value}
      </div>
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-full border px-3 py-1 text-[13px] transition-colors",
        active
          ? "border-[hsl(var(--brand-cyan))]/40 bg-[hsl(var(--brand-cyan))]/10 text-[#D6D8D8]"
          : "border-white/10 text-[#D6D8D8]/70 hover:border-white/20"
      )}
    >
      {children}
    </button>
  );
}
