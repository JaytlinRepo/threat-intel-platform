import { canonicalizeIndicator } from "@/lib/indicator-normalize";
import { pushIndicatorToIntegrations } from "@/lib/integrations/push-indicator";
import { resolveCredentialsForKind } from "@/lib/integration-credentials";
import { computeIndicatorVerdict } from "@/lib/indicator-verdict";
import type { Indicator, Integration, IntegrationSyncEvent } from "@/lib/types";

/** Demo / in-memory path — pushes to connected D&R integrations after promote. */
export async function pushIndicatorOnPromoteClient(input: {
  tenantId: string;
  actorId: string;
  indicator: Indicator;
  integrations: Integration[];
  evidence: import("@/lib/types").Evidence[];
  sources: Record<string, import("@/lib/types").Source>;
  apply: (applied: {
    integration: Integration;
    syncEvent: IntegrationSyncEvent;
    auditEntry: import("@/lib/types").AuditEntry;
  }) => void;
}): Promise<void> {
  const indicator = canonicalizeIndicator(input.indicator);
  const verdictScore = computeIndicatorVerdict(indicator, input.evidence, input.sources).score;
  const { applyIntegrationPush } = await import("@/lib/connectors/apply-integration-push");
  const { isCustomerConnectorKind } = await import("@/lib/integration-catalog");
  const customerIntegrations = input.integrations.filter((i) => isCustomerConnectorKind(i.kind));

  const summary = await pushIndicatorToIntegrations({
    tenantId: input.tenantId,
    indicator,
    integrations: customerIntegrations,
    verdictScore,
    resolveConfig: (integration) => resolveCredentialsForKind(integration.kind, [integration.id]),
  });

  for (const result of summary.results) {
    if (result.skipped || !result.integrationId) continue;
    const integration = customerIntegrations.find((i) => i.id === result.integrationId);
    if (!integration) continue;

    const applied = applyIntegrationPush(
      { integration },
      {
        integrationId: integration.id,
        actorId: input.actorId,
        outcome: result.outcome ?? "failure",
        durationMs: result.durationMs ?? 0,
        accepted: Boolean(result.accepted),
        errorMessage: result.errorMessage,
        indicatorValue: indicator.value,
      }
    );
    input.apply(applied);
  }
}
