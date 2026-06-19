import { isPersistenceEnabledClient } from "@/lib/persistence/config";
import {
  applyIndicatorEnrichmentPersistenceAction,
  appendAuditPersistenceAction,
  appendEventPersistenceAction,
  createCasePersistenceAction,
  createIntegrationPersistenceAction,
  ingestNormalizedClaimsPersistenceAction,
  promoteIndicatorPersistenceAction,
  replaceIntegrationPersistenceAction,
  submitIndicatorPersistenceAction,
  updateCasePersistenceAction,
  updateIndicatorPersistenceAction,
  updateUserProfilePersistenceAction,
  updateUserPermissionsPersistenceAction,
  createServicePrincipalPersistenceAction,
  revokeServicePrincipalPersistenceAction,
  createWebhookPersistenceAction,
  removeWebhookPersistenceAction,
  createSavedSearchPersistenceAction,
  removeSavedSearchPersistenceAction,
  createWatchlistPersistenceAction,
  removeWatchlistPersistenceAction,
  createIntelligenceRequirementPersistenceAction,
  updateIntelligenceRequirementPersistenceAction,
} from "@/lib/persistence/actions";
import type {
  AuditEntry,
  Case,
  Evidence,
  Indicator,
  Integration,
  PlatformEvent,
  User,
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

export async function syncUpdateIndicator(input: {
  actorId: string;
  indicator: Indicator;
  auditEntry: AuditEntry;
}) {
  if (!shouldSync()) return;
  await updateIndicatorPersistenceAction(input);
}

export async function syncAppendAudit(input: {
  actorId: string;
  auditEntry: AuditEntry;
}) {
  if (!shouldSync()) return;
  await appendAuditPersistenceAction(input);
}

export async function syncAppendEvent(input: {
  actorId: string;
  platformEvent: PlatformEvent;
}) {
  if (!shouldSync()) return;
  await appendEventPersistenceAction(input);
}

export async function syncUpdateUserProfile(input: {
  actorId: string;
  userId: string;
  patch: Pick<Partial<User>, "fullName" | "positionTitle">;
}) {
  if (!shouldSync()) return;
  await updateUserProfilePersistenceAction(input);
}

export async function syncUpdateUserPermissions(input: {
  actorId: string;
  userId: string;
  patch: Partial<Pick<User, "canRead" | "canEdit" | "canSubmitIndicators">>;
}) {
  if (!shouldSync()) return null;
  return updateUserPermissionsPersistenceAction(input);
}

export async function syncCreateServicePrincipal(input: {
  actorId: string;
  principal: import("@/lib/types").ServicePrincipal;
  secret?: string;
}) {
  if (!shouldSync()) return;
  await createServicePrincipalPersistenceAction(input);
}

export async function syncRevokeServicePrincipal(input: {
  actorId: string;
  principalId: string;
}) {
  if (!shouldSync()) return;
  await revokeServicePrincipalPersistenceAction(input);
}

export async function syncCreateWebhook(input: {
  actorId: string;
  webhook: import("@/lib/types").WebhookSubscription;
  signingSecret: string;
}) {
  if (!shouldSync()) return;
  await createWebhookPersistenceAction(input);
}

export async function syncRemoveWebhook(input: {
  actorId: string;
  webhookId: string;
}) {
  if (!shouldSync()) return;
  await removeWebhookPersistenceAction(input);
}

export async function syncCreateSavedSearch(input: {
  actorId: string;
  search: import("@/lib/types").SavedSearch;
}) {
  if (!shouldSync()) return;
  await createSavedSearchPersistenceAction(input);
}

export async function syncRemoveSavedSearch(input: {
  actorId: string;
  searchId: string;
}) {
  if (!shouldSync()) return;
  await removeSavedSearchPersistenceAction(input);
}

export async function syncCreateWatchlist(input: {
  actorId: string;
  watchlist: import("@/lib/types").Watchlist;
}) {
  if (!shouldSync()) return;
  await createWatchlistPersistenceAction(input);
}

export async function syncRemoveWatchlist(input: {
  actorId: string;
  watchlistId: string;
}) {
  if (!shouldSync()) return;
  await removeWatchlistPersistenceAction(input);
}

export async function syncCreateIntelligenceRequirement(input: {
  actorId: string;
  requirement: import("@/lib/types").IntelligenceRequirement;
}) {
  if (!shouldSync()) return;
  await createIntelligenceRequirementPersistenceAction(input);
}

export async function syncUpdateIntelligenceRequirement(input: {
  actorId: string;
  requirement: import("@/lib/types").IntelligenceRequirement;
}) {
  if (!shouldSync()) return;
  await updateIntelligenceRequirementPersistenceAction(input);
}
