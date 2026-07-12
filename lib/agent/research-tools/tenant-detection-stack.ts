/**
 * Platform-only — read-only detection-stack health from integrations + sync events.
 * Never exposes credentials, auth secrets, or service principals.
 */

import type { Integration, IntegrationStatus, IntegrationSyncEvent } from "@/lib/types";
import type { AgentResearchRunContext } from "./context";
import type { AgentResearchToolResult } from "./types";

function wantsStackHealth(question: string): boolean {
  return /\b(connector|integration|detection stack|d&r|siem|edr|sync (health|status)|degraded|disconnected|paused|healthy)\b/i.test(
    question
  );
}

function latestSync(
  events: IntegrationSyncEvent[],
  integrationId: string
): IntegrationSyncEvent | undefined {
  return events
    .filter((event) => event.integrationId === integrationId)
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
}

function statusLabel(status: IntegrationStatus): string {
  return status.replace(/_/g, " ");
}

export function runTenantDetectionStackHealthTool(
  ctx: AgentResearchRunContext
): AgentResearchToolResult | null {
  if (!ctx.tenant) return null;
  if (ctx.surface === "analyst_ide") return null;
  if (!wantsStackHealth(ctx.question)) return null;

  const integrations = ctx.tenant.integrations ?? [];
  const syncEvents = ctx.tenant.integrationSyncEvents ?? [];

  if (integrations.length === 0) {
    return {
      toolId: "tenant_detection_stack_health",
      label: "Detection stack health",
      detail: "no connectors",
      claims: [
        {
          id: "stack_empty",
          source: "tenant_detection_stack",
          fact: "No connectors are configured in this tenant yet.",
        },
      ],
    };
  }

  const byStatus: Partial<Record<IntegrationStatus, number>> = {};
  for (const row of integrations) {
    byStatus[row.status] = (byStatus[row.status] ?? 0) + 1;
  }

  const rollup = Object.entries(byStatus)
    .map(([status, count]) => `**${statusLabel(status as IntegrationStatus)}** × ${count}`)
    .join(", ");

  const claims: AgentResearchToolResult["claims"] = [
    {
      id: "stack_rollup",
      source: "tenant_detection_stack",
      fact: `Detection stack: **${integrations.length}** connector${
        integrations.length === 1 ? "" : "s"
      } — ${rollup}.`,
    },
  ];

  const attention = integrations
    .filter((row) => row.status === "degraded" || row.status === "disconnected")
    .slice(0, 8);

  if (attention.length === 0) {
    claims.push({
      id: "stack_attention_none",
      source: "tenant_detection_stack",
      fact: "No connectors are currently **degraded** or **disconnected**.",
    });
  } else {
    for (const row of attention) {
      claims.push({
        id: `stack_attn_${row.id}`,
        source: "tenant_detection_stack",
        fact: formatConnectorLine(row, latestSync(syncEvents, row.id)),
      });
    }
  }

  // Always surface a short healthy sample so the agent can name working controls.
  const healthy = integrations
    .filter((row) => row.status === "healthy")
    .slice(0, 4);
  for (const row of healthy) {
    claims.push({
      id: `stack_ok_${row.id}`,
      source: "tenant_detection_stack",
      fact: formatConnectorLine(row, latestSync(syncEvents, row.id)),
    });
  }

  return {
    toolId: "tenant_detection_stack_health",
    label: "Detection stack health",
    detail: `${integrations.length} connectors`,
    claims,
  };
}

function formatConnectorLine(
  row: Integration,
  sync: IntegrationSyncEvent | undefined
): string {
  const lastActivity = row.lastPullAt ?? row.lastPushAt;
  const syncBit = sync
    ? `; last sync **${sync.outcome}** (${sync.direction})`
    : lastActivity
      ? `; last activity ${lastActivity.slice(0, 10)}`
      : "";
  const errors =
    row.errorCount24h > 0 ? `; **${row.errorCount24h}** errors/24h` : "";
  return `**${row.displayName}** (${row.vendor} · ${row.category.replace(
    /_/g,
    " "
  )}) — status **${statusLabel(row.status)}**${syncBit}${errors}.`;
}
