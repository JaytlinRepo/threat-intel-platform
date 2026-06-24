import {
  pushIndicatorToIntegrations,
  runIntegrationPushWithConfig,
  type IntegrationPushJobResult,
  type PushOnPromoteSummary,
} from "@/lib/integrations/push-indicator";
import { resolveServerCredentialsForKind } from "@/lib/server/tenant-credentials";
import type { Indicator, Integration } from "@/lib/types";

export type { IntegrationPushJobResult, PushOnPromoteSummary };

export async function runIntegrationPushJob(input: {
  tenantId: string;
  integration: Integration;
  indicator: Indicator;
  verdictScore: number;
}): Promise<IntegrationPushJobResult> {
  const config = await resolveServerCredentialsForKind(input.tenantId, input.integration.kind, [
    input.integration.id,
  ]);
  return runIntegrationPushWithConfig({
    tenantId: input.tenantId,
    integration: input.integration,
    indicator: input.indicator,
    verdictScore: input.verdictScore,
    config,
  });
}

export async function pushIndicatorToIntegrationsServer(input: {
  tenantId: string;
  indicator: Indicator;
  integrations: Integration[];
  verdictScore: number;
}): Promise<PushOnPromoteSummary> {
  return pushIndicatorToIntegrations({
    ...input,
    resolveConfig: (integration) =>
      resolveServerCredentialsForKind(input.tenantId, integration.kind, [integration.id]),
  });
}
