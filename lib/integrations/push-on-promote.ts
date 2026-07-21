import { computeIndicatorVerdict } from "@/lib/indicator-verdict";
import { getDb } from "@/lib/db/transaction-context";
import { withTenantContext } from "@/lib/db/tenant-context";
import { isCustomerConnectorKind } from "@/lib/integration-catalog";
import { pushIndicatorToIntegrationsServer } from "@/lib/jobs/run-integration-push";
import { isPersistenceEnabled } from "@/lib/persistence/config";
import {
  listTenantIntegrations,
  recordIntegrationPush,
} from "@/lib/persistence/repositories/integration-push";
import { toEvidence, toIndicator, toSource } from "@/lib/persistence/mappers";
import type { PushOnPromoteSummary } from "@/lib/integrations/push-indicator";

export async function pushIndicatorOnPromoteJob(input: {
  tenantId: string;
  actorId: string;
  indicatorId: string;
}): Promise<PushOnPromoteSummary> {
  if (!isPersistenceEnabled()) {
    return { attempted: 0, pushed: 0, skipped: 0, failures: 0, results: [] };
  }

  // Load (short tx) → push HTTP to D&R integrations (outside any tx, so a
  // slow/unreachable connector can't hold a DB connection) → record (short tx).
  const loaded = await withTenantContext(input.tenantId, async () => {
    const indicatorRow = await getDb().indicator.findFirst({
      where: { id: input.indicatorId, tenantId: input.tenantId },
    });
    if (!indicatorRow || indicatorRow.state !== "published") {
      return null;
    }

    const [evidenceRows, sourceRows, integrations] = await Promise.all([
      getDb().evidence.findMany({
        where: { tenantId: input.tenantId, subjectId: input.indicatorId },
      }),
      getDb().source.findMany({ where: { tenantId: input.tenantId } }),
      listTenantIntegrations({ tenantId: input.tenantId, actorId: input.actorId }),
    ]);

    const indicator = toIndicator(indicatorRow);
    const evidence = evidenceRows.map(toEvidence);
    const sources = Object.fromEntries(sourceRows.map((s) => [s.id, toSource(s)]));
    const verdictScore = computeIndicatorVerdict(indicator, evidence, sources).score;
    const customerIntegrations = integrations.filter((i) => isCustomerConnectorKind(i.kind));

    return { indicator, verdictScore, customerIntegrations };
  });

  if (!loaded) {
    return { attempted: 0, pushed: 0, skipped: 0, failures: 0, results: [] };
  }
  const { indicator, verdictScore, customerIntegrations } = loaded;

  const summary = await pushIndicatorToIntegrationsServer({
    tenantId: input.tenantId,
    indicator,
    integrations: customerIntegrations,
    verdictScore,
  });

  await withTenantContext(input.tenantId, async () => {
    for (const result of summary.results) {
      if (result.skipped || !result.integrationId) continue;
      await recordIntegrationPush(
        { tenantId: input.tenantId, actorId: input.actorId },
        {
          integrationId: result.integrationId,
          actorId: input.actorId,
          outcome: result.outcome ?? "failure",
          durationMs: result.durationMs ?? 0,
          accepted: Boolean(result.accepted),
          errorMessage: result.errorMessage,
          indicatorValue: indicator.value,
        }
      );
    }
  });

  return summary;
}
