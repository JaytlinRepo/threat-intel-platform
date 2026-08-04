/**
 * Drain the post-ingest enrichment outbox: standard-mode enrichIndicator +
 * apply evidence. Soft vendor budgets alert ops but never block enrichment.
 */

import { applicableEnrichmentKinds, enrichIndicator } from "@/lib/enrichment/orchestrator";
import {
  ingestEnrichBatchSize,
  isIngestAutoEnrichEnabled,
} from "@/lib/enrichment/ingest-auto-enrich-config";
import { shouldSkipIngestAutoEnrich } from "@/lib/enrichment/ingest-auto-enrich-gates";
import {
  claimPendingIndicatorEnrichments,
  completePendingIndicatorEnrichment,
  deferPendingIndicatorEnrichment,
} from "@/lib/enrichment/pending-ingest-enrichment-queue";
import { recordVendorLiveCall } from "@/lib/enrichment/vendor-api-budget";
import { AdapterError } from "@/lib/connectors/types";
import { isDatabaseConfigured } from "@/lib/db/config";
import { withTenantContext } from "@/lib/db/tenant-context";
import { resolveServerCredentialsForKind } from "@/lib/server/tenant-credentials";
import { applyIndicatorEnrichment } from "@/lib/persistence/repositories/indicators";
import { getDb } from "@/lib/db/transaction-context";
import { toEvidence, toIndicator, toSource } from "@/lib/persistence/mappers";
import { computeVerdict } from "@/lib/scoring";
import { sendOpsAlert } from "@/lib/email/ops-alerts";
import type { IntegrationKind } from "@/lib/types";

export type PendingIndicatorEnrichmentJobResult = {
  enabled: boolean;
  claimed: number;
  completed: number;
  deferred: number;
  skipped: number;
  skippedRecentlyEnriched: number;
  skippedLowSeverity: number;
  budgetAlerts: string[];
  errors: string[];
};

export async function runPendingIndicatorEnrichmentJob(): Promise<PendingIndicatorEnrichmentJobResult> {
  const ingestEnabled = isIngestAutoEnrichEnabled();
  // Always drain analyst bulk_submit; feed/SIEM rows only when ingest auto-enrich is on.
  const claimed = await claimPendingIndicatorEnrichments(
    ingestEnrichBatchSize(),
    ingestEnabled ? undefined : { reasons: ["bulk_submit"] }
  );

  if (!ingestEnabled && claimed.length === 0) {
    return {
      enabled: false,
      claimed: 0,
      completed: 0,
      deferred: 0,
      skipped: 0,
      skippedRecentlyEnriched: 0,
      skippedLowSeverity: 0,
      budgetAlerts: [],
      errors: [],
    };
  }

  let completed = 0;
  let deferred = 0;
  let skipped = 0;
  let skippedRecentlyEnriched = 0;
  let skippedLowSeverity = 0;
  const budgetAlerts: string[] = [];
  const errors: string[] = [];

  for (const row of claimed) {
    try {
      const outcome = await enrichOnePendingRow(row);
      if (outcome.status === "completed") {
        completed += 1;
        for (const alert of outcome.budgetAlerts) {
          if (!budgetAlerts.includes(alert)) budgetAlerts.push(alert);
        }
      } else if (outcome.status === "skipped") {
        skipped += 1;
        if (outcome.reason === "recently_enriched") skippedRecentlyEnriched += 1;
        else if (outcome.reason === "low_severity") skippedLowSeverity += 1;
        await completePendingIndicatorEnrichment(row.id, row.tenantId);
      } else if (outcome.status === "deferred") {
        deferred += 1;
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      errors.push(`${row.tenantId}/${row.indicatorId}: ${message}`);
      await deferPendingIndicatorEnrichment({
        id: row.id,
        tenantId: row.tenantId,
        attempts: row.attempts + 1,
        error: message,
        retryAfterMs:
          err instanceof AdapterError && err.retryAfterSeconds
            ? err.retryAfterSeconds * 1000
            : undefined,
      });
      deferred += 1;
    }
  }

  for (const line of budgetAlerts) {
    await sendOpsAlert({
      title: "Ingest enrichment vendor budget exceeded",
      body: line,
      eventType: "ingest_enrich_budget",
      details: { line },
    }).catch(() => undefined);
  }

  return {
    enabled: ingestEnabled || claimed.length > 0,
    claimed: claimed.length,
    completed,
    deferred,
    skipped,
    skippedRecentlyEnriched,
    skippedLowSeverity,
    budgetAlerts,
    errors,
  };
}

type EnrichOneOutcome =
  | { status: "completed"; budgetAlerts: string[] }
  | { status: "skipped"; reason?: "recently_enriched" | "low_severity" | "other" }
  | { status: "deferred" };

type LoadedPendingRow = {
  indicator: ReturnType<typeof toIndicator>;
  kinds: IntegrationKind[];
  credsByKind: Map<IntegrationKind, Record<string, string>>;
};

/** DB-only load + gate check — safe inside a short tenant-context transaction. */
async function loadPendingRowForEnrichment(row: {
  id: string;
  tenantId: string;
  indicatorId: string;
  reason: string;
}): Promise<{ status: "ready"; data: LoadedPendingRow } | { status: "skipped"; reason?: "recently_enriched" | "low_severity" | "other" }> {
  return withTenantContext(row.tenantId, async () => {
    const db = getDb();
    const indicatorRow = await db.indicator.findFirst({
      where: { id: row.indicatorId, tenantId: row.tenantId },
    });
    if (!indicatorRow) {
      await completePendingIndicatorEnrichment(row.id, row.tenantId);
      return { status: "skipped", reason: "other" };
    }

    const indicator = toIndicator(indicatorRow);
    const kinds = applicableEnrichmentKinds(indicator.type);
    if (kinds.length === 0) {
      await completePendingIndicatorEnrichment(row.id, row.tenantId);
      return { status: "skipped", reason: "other" };
    }

    const [evidenceRows, sourceRows] = await Promise.all([
      db.evidence.findMany({
        where: { tenantId: row.tenantId, subjectId: indicator.id },
      }),
      db.source.findMany({ where: { tenantId: row.tenantId } }),
    ]);
    const evidence = evidenceRows.map(toEvidence);
    const sources = Object.fromEntries(sourceRows.map((s) => [s.id, toSource(s)]));
    const verdict = computeVerdict(indicator, evidence, sources);

    const gate = shouldSkipIngestAutoEnrich({
      indicatorId: indicator.id,
      evidence,
      sources,
      score: verdict.score,
      reason: row.reason,
    });
    if (gate.skip) {
      await completePendingIndicatorEnrichment(row.id, row.tenantId);
      return { status: "skipped", reason: gate.reason };
    }

    const credsByKind = new Map<IntegrationKind, Record<string, string>>();
    await Promise.all(
      kinds.map(async (kind) => {
        credsByKind.set(
          kind,
          await resolveServerCredentialsForKind(row.tenantId, kind, [])
        );
      })
    );

    return { status: "ready", data: { indicator, kinds, credsByKind } };
  });
}

/** Apply the vendor enrichment result + drain the outbox row — DB-only, safe
 *  inside a short tenant-context transaction. */
async function applyPendingRowEnrichment(
  row: { id: string; tenantId: string },
  indicatorId: string,
  result: Awaited<ReturnType<typeof enrichIndicator>>
): Promise<string[]> {
  return withTenantContext(row.tenantId, async () => {
    const budgetAlerts: string[] = [];
    for (const source of result.sources) {
      if (source.status === "skipped") continue;
      if (source.libraryFetchedAt) continue;
      const recorded = recordVendorLiveCall(source.kind as IntegrationKind);
      if (recorded.shouldAlertBudgetExceeded) {
        budgetAlerts.push(
          `${source.kind}: ${recorded.used} live calls today (soft budget ${recorded.budget}). Enrichment continues.`
        );
      }
    }

    await applyIndicatorEnrichment(
      { tenantId: row.tenantId, actorId: "system:ingest-enrich" },
      { indicatorId, enrichment: result }
    );

    await completePendingIndicatorEnrichment(row.id, row.tenantId);
    return budgetAlerts;
  });
}

async function enrichOnePendingRow(row: {
  id: string;
  tenantId: string;
  indicatorId: string;
  attempts: number;
  reason: string;
}): Promise<EnrichOneOutcome> {
  if (!isDatabaseConfigured()) {
    await completePendingIndicatorEnrichment(row.id, row.tenantId);
    return { status: "skipped", reason: "other" };
  }

  const loaded = await loadPendingRowForEnrichment(row);
  if (loaded.status === "skipped") {
    return { status: "skipped", reason: loaded.reason };
  }

  const { indicator, credsByKind } = loaded.data;

  // Vendor HTTP calls run OUTSIDE any transaction — they'd blow the 5s
  // interactive-transaction budget (see withTenantContext).
  const result = await enrichIndicator({
    tenantId: row.tenantId,
    indicatorType: indicator.type,
    indicatorValue: indicator.value,
    toolPlanMode: "standard",
    resolveCredentials: (kind) => credsByKind.get(kind) ?? {},
  });

  const budgetAlerts = await applyPendingRowEnrichment(row, indicator.id, result);
  return { status: "completed", budgetAlerts };
}
