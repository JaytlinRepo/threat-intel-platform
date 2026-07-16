"use client";

import { relativeTime, cn } from "@/lib/utils";
import type { ConnectorHealthRow } from "@/lib/ops/connector-health";
import { userFacingSyncError } from "@/lib/user-facing-errors";

export function ConnectorHealthStatusPill({
  status,
  authConfigured,
}: {
  status: ConnectorHealthRow["status"];
  authConfigured: boolean;
}) {
  if (!authConfigured) {
    return (
      <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[11px] uppercase tracking-widest text-amber-800 dark:text-amber-300">
        Setup needed
      </span>
    );
  }
  const map: Record<string, string> = {
    healthy: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
    degraded: "border-amber-400/30 bg-amber-400/10 text-amber-800 dark:text-amber-300",
    disconnected: "border-red-400/30 bg-red-400/10 text-red-700 dark:text-red-300",
    paused: "border-foreground/15 bg-foreground/[0.04] dark:bg-black/20 text-foreground/70",
    never_configured: "border-foreground/10 text-foreground/65",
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

export function ConnectorHealthRowItem({ row }: { row: ConnectorHealthRow }) {
  return (
    <li className="grid grid-cols-[1fr_1fr_0.7fr_0.6fr_0.6fr_0.8fr] gap-3 px-5 py-3 text-[13px] items-center">
      <div className="min-w-0">
        <div className="truncate font-medium text-foreground">{row.tenantName}</div>
        <div className="truncate text-foreground/65">
          {row.displayName} · <span className="font-mono text-[12px]">{row.kind}</span>
        </div>
      </div>
      <div>
        <ConnectorHealthStatusPill status={row.status} authConfigured={row.authConfigured} />
      </div>
      <div className="text-foreground/75">{row.lastSyncAt ? relativeTime(row.lastSyncAt) : "—"}</div>
      <div className="font-mono tabular-nums text-foreground">{row.pushCount24h}</div>
      <div
        className={cn(
          "font-mono tabular-nums",
          row.errorCount24h > 0 ? "text-amber-800 dark:text-amber-300" : "text-foreground/70"
        )}
      >
        {row.errorCount24h}
      </div>
      <div
        className="truncate text-foreground/65"
        title={row.lastSyncError ? userFacingSyncError(row.lastSyncError, { vendorName: row.displayName }) : undefined}
      >
        {row.lastSyncError
          ? userFacingSyncError(row.lastSyncError, { vendorName: row.displayName })
          : "—"}
      </div>
    </li>
  );
}
