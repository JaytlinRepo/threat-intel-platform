"use client";

import { useEffect, useMemo, useState } from "react";
import { useCurrentUser } from "@/components/ops/use-current-user";
import { ConnectorHealthRowItem } from "@/components/ops/connector-health-widgets";
import {
  OpsErrorBanner,
  OpsFilterChip,
  OpsInfoBanner,
  OpsPageHeader,
  OpsStatCard,
} from "@/components/ops/ops-detail-shared";
import { getConnectorHealthAction } from "@/lib/ops/connector-health-actions";
import { connectorNeedsAttention } from "@/lib/ops/connector-health-attention";
import type { ConnectorHealthSnapshot } from "@/lib/ops/connector-health";
import { Activity, CircleAlert, Link2, XCircle } from "lucide-react";
import { BRAND_NAME } from "@/lib/brand";

export default function ConnectorHealthPage() {
  const user = useCurrentUser();
  const [snapshot, setSnapshot] = useState<ConnectorHealthSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "attention">("attention");

  useEffect(() => {
    if (!user) return;
    void getConnectorHealthAction({ userId: user.id })
      .then(setSnapshot)
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, [user]);

  const rows = useMemo(() => {
    if (!snapshot) return [];
    if (filter === "all") return snapshot.rows;
    return snapshot.rows.filter(connectorNeedsAttention);
  }, [snapshot, filter]);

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
        title="Connector health"
        description={`Environment connectors across all customer tenants — auth, sync failures, and quota. Operational detail for ${BRAND_NAME} administrators; not shown to tenant admins.`}
      />

      {error && <OpsErrorBanner message={error} />}

      {snapshot?.backend === "disabled" && (
        <OpsInfoBanner
          message={
            <>
              Set <span className="font-mono">DATABASE_URL</span> to monitor live connector health
              across tenants.
            </>
          }
        />
      )}

      {snapshot?.backend === "active" && (
        <>
          <div className="grid gap-4 sm:grid-cols-4">
            <OpsStatCard icon={Link2} label="Connectors" value={String(snapshot.summary.total)} />
            <OpsStatCard
              icon={Activity}
              label="Healthy"
              value={String(snapshot.summary.healthy)}
              tone="emerald"
            />
            <OpsStatCard
              icon={CircleAlert}
              label="Degraded"
              value={String(snapshot.summary.degraded)}
              tone="amber"
            />
            <OpsStatCard
              icon={XCircle}
              label="Disconnected"
              value={String(snapshot.summary.disconnected)}
              tone="red"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <OpsFilterChip active={filter === "attention"} onClick={() => setFilter("attention")}>
              Needs attention
            </OpsFilterChip>
            <OpsFilterChip active={filter === "all"} onClick={() => setFilter("all")}>
              All connectors
            </OpsFilterChip>
          </div>

          <div className="overflow-hidden rounded-xl border border-foreground/10 bg-card">
            <div className="grid grid-cols-[1fr_1fr_0.7fr_0.6fr_0.6fr_0.8fr] gap-3 border-b border-foreground/10 bg-foreground/[0.03] px-5 py-3 text-[11px] uppercase tracking-[0.16em] text-foreground/70">
              <div>Tenant / connector</div>
              <div>Status</div>
              <div>Last sync</div>
              <div>Push 24h</div>
              <div>Errors 24h</div>
              <div>Last error</div>
            </div>
            <ul className="divide-y divide-foreground/[0.06]">
              {rows.length === 0 && (
                <li className="px-5 py-8 text-[14px] text-foreground/70">
                  {filter === "attention"
                    ? "No connectors need attention right now."
                    : "No customer environment connectors configured."}
                </li>
              )}
              {rows.map((row) => (
                <ConnectorHealthRowItem key={`${row.tenantId}-${row.integrationId}`} row={row} />
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
