import { isPersistenceEnabledClient } from "@/lib/persistence/config";
import {
  applyIndicatorEnrichmentPersistenceAction,
  createCasePersistenceAction,
  createIntegrationPersistenceAction,
  ingestNormalizedClaimsPersistenceAction,
  promoteIndicatorPersistenceAction,
  replaceIntegrationPersistenceAction,
  submitIndicatorPersistenceAction,
  updateCasePersistenceAction,
} from "@/lib/persistence/actions";
import type {
  AuditEntry,
  Case,
  Evidence,
  Indicator,
  Integration,
  PlatformEvent,
} from "@/lib/types";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { NormalizedClaim } from "@/lib/connectors/types";

function shouldSync(): boolean {
  return typeof window !== "undefined" && isPersistenceEnabledClient();
}

export async function syncSubmitIndicator(input: {
  actorId: string;
  indicator: Indicator;
  evidence: Evidence[];
  auditEntry: AuditEntry;
  platformEvent: PlatformEvent;
}) {
  if (!shouldSync()) return;
  await submitIndicatorPersistenceAction(input);
}

export async function syncPromoteIndicator(input: {
  actorId: string;
  indicatorId: string;
  auditEntry: AuditEntry;
  platformEvent: PlatformEvent;
}) {
  if (!shouldSync()) return;
  await promoteIndicatorPersistenceAction(input);
}

export async function syncApplyIndicatorEnrichment(input: {
  actorId: string;
  indicatorId: string;
  enrichment: EnrichmentResult;
  auditEntry: AuditEntry;
  platformEvent: PlatformEvent;
}) {
  if (!shouldSync()) return;
  await applyIndicatorEnrichmentPersistenceAction(input);
}

export async function syncCreateCase(input: {
  actorId: string;
  case: Case;
  auditEntry: AuditEntry;
  platformEvent: PlatformEvent;
}) {
  if (!shouldSync()) return;
  await createCasePersistenceAction(input);
}

export async function syncUpdateCase(input: {
  actorId: string;
  case: Case;
  auditEntry: AuditEntry;
  platformEvents: PlatformEvent[];
}) {
  if (!shouldSync()) return;
  await updateCasePersistenceAction(input);
}

export async function syncCreateIntegration(input: {
  actorId: string;
  integration: Integration;
}) {
  if (!shouldSync()) return;
  await createIntegrationPersistenceAction(input);
}

export async function syncReplaceIntegration(input: {
  actorId: string;
  integration: Integration;
  platformEvents?: PlatformEvent[];
}) {
  if (!shouldSync()) return;
  await replaceIntegrationPersistenceAction(input);
}

export async function syncIngestNormalizedClaims(input: {
  actorId: string;
  integrationId: string;
  sourceId: string;
  claims: NormalizedClaim[];
  outcome: "success" | "partial" | "failure";
  durationMs: number;
  quotaUsedPct?: number;
  errorMessage?: string;
  recordCount?: number;
}) {
  if (!shouldSync()) return null;
  return ingestNormalizedClaimsPersistenceAction(input);
}
