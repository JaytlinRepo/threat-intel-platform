import { runAdapterPush } from "@/lib/connectors/runner";
import type { PushCommand } from "@/lib/connectors/types";
import {
  integrationEligibleForIndicatorPush,
  pushActionForIntegration,
} from "@/lib/integrations/push-eligibility";
import type { Indicator, Integration, IntegrationKind } from "@/lib/types";
import { normalizeIndicatorValue } from "@/lib/indicator-normalize";

export type IntegrationPushJobResult = {
  skipped: boolean;
  reason?: string;
  integrationId?: string;
  outcome?: "success" | "partial" | "failure";
  durationMs?: number;
  accepted?: boolean;
  vendorRecordId?: string;
  errorMessage?: string;
  errorKind?: string;
};

export async function runIntegrationPushWithConfig(input: {
  tenantId: string;
  integration: Integration;
  indicator: Indicator;
  verdictScore: number;
  config: Record<string, unknown>;
}): Promise<IntegrationPushJobResult> {
  const { integration, indicator, verdictScore, config } = input;

  if (!integrationEligibleForIndicatorPush(integration, indicator, verdictScore)) {
    return { skipped: true, reason: "not_eligible" };
  }

  const command: PushCommand = {
    indicatorType: indicator.type,
    indicatorValue: normalizeIndicatorValue(indicator.type, indicator.value),
    action: pushActionForIntegration(integration) as PushCommand["action"],
    verdictScore,
  };

  const pushOutcome = await runAdapterPush({
    integrationId: integration.id,
    tenantId: input.tenantId,
    kind: integration.kind as IntegrationKind,
    config,
    command,
  });

  const accepted =
    pushOutcome.outcome === "success" && pushOutcome.pushResult?.outcome === "accepted";
  const outcome =
    pushOutcome.outcome === "failure" ? "failure" : accepted ? "success" : "partial";

  return {
    skipped: false,
    integrationId: integration.id,
    outcome,
    durationMs: pushOutcome.durationMs,
    accepted,
    vendorRecordId: pushOutcome.pushResult?.vendorRecordId,
    errorMessage:
      pushOutcome.errorMessage ??
      (pushOutcome.pushResult?.outcome === "rejected"
        ? pushOutcome.pushResult.errorMessage
        : undefined),
    errorKind: pushOutcome.errorKind,
  };
}

export type PushOnPromoteSummary = {
  attempted: number;
  pushed: number;
  skipped: number;
  failures: number;
  results: IntegrationPushJobResult[];
};

export async function pushIndicatorToIntegrations(input: {
  tenantId: string;
  indicator: Indicator;
  integrations: Integration[];
  verdictScore: number;
  resolveConfig: (integration: Integration) => Record<string, unknown> | Promise<Record<string, unknown>>;
}): Promise<PushOnPromoteSummary> {
  const results: IntegrationPushJobResult[] = [];
  let pushed = 0;
  let skipped = 0;
  let failures = 0;

  for (const integration of input.integrations) {
    const config = await input.resolveConfig(integration);
    const result = await runIntegrationPushWithConfig({
      tenantId: input.tenantId,
      integration,
      indicator: input.indicator,
      verdictScore: input.verdictScore,
      config,
    });
    results.push(result);
    if (result.skipped) {
      skipped += 1;
      continue;
    }
    if (result.outcome === "failure") failures += 1;
    else if (result.accepted) pushed += 1;
  }

  return {
    attempted: results.filter((r) => !r.skipped).length,
    pushed,
    skipped,
    failures,
    results,
  };
}
