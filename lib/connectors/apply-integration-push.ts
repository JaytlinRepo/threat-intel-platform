import type { AuditEntry, Integration, IntegrationSyncEvent } from "@/lib/types";

export interface ApplyIntegrationPushInput {
  integrationId: string;
  actorId: string;
  outcome: "success" | "partial" | "failure";
  durationMs: number;
  accepted: boolean;
  errorMessage?: string;
  indicatorValue?: string;
}

export interface ApplyIntegrationPushResult {
  integration: Integration;
  syncEvent: IntegrationSyncEvent;
  auditEntry: AuditEntry;
}

/** Pure push outcome — shared by Zustand and Postgres paths. */
export function applyIntegrationPush(
  state: { integration: Integration },
  input: ApplyIntegrationPushInput
): ApplyIntegrationPushResult {
  const now = new Date().toISOString();
  const syncOutcome =
    input.outcome === "failure" ? "failure" : input.accepted ? "success" : "partial";

  const syncEvent: IntegrationSyncEvent = {
    id: `iev_${Math.random().toString(36).slice(2, 10)}`,
    integrationId: input.integrationId,
    at: now,
    direction: "push",
    outcome: syncOutcome,
    durationMs: input.durationMs,
    recordCount: input.accepted ? 1 : 0,
    errorMessage: input.errorMessage,
  };

  const integration: Integration = {
    ...state.integration,
    lastPushAt: now,
    pushCount24h: input.accepted
      ? state.integration.pushCount24h + 1
      : state.integration.pushCount24h,
    errorCount24h:
      input.outcome === "failure"
        ? state.integration.errorCount24h + 1
        : state.integration.errorCount24h,
    status:
      input.outcome === "failure"
        ? "degraded"
        : input.accepted
          ? "healthy"
          : state.integration.status,
    updatedAt: now,
  };

  const auditEntry: AuditEntry = {
    id: `a_${Math.random().toString(36).slice(2, 10)}`,
    at: now,
    actorId: input.actorId,
    actorKind: "user",
    action: "integration.push",
    resourceKind: "integration",
    resourceId: input.integrationId,
    justification: input.indicatorValue
      ? `Pushed ${input.indicatorValue} · ${syncOutcome}`
      : `Connector push · ${syncOutcome}`,
  };

  return { integration, syncEvent, auditEntry };
}
