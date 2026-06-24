import type { ConnectorHealthRow } from "@/lib/ops/connector-health";

export function connectorNeedsAttention(row: ConnectorHealthRow): boolean {
  return (
    !row.authConfigured ||
    row.status === "degraded" ||
    row.status === "disconnected" ||
    row.errorCount24h > 0 ||
    row.lastSyncOutcome === "failure"
  );
}
