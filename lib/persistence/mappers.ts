import type {
  ActivityClass,
  AuditAction,
  AuditEntry,
  Case,
  CaseAction,
  CaseNote,
  CaseSeverity,
  CaseStatus,
  CaseTemplateKind,
  CaseTimelineEntry,
  ChainOfCustodyEntry,
  ClaimType,
  Evidence,
  Indicator,
  IndicatorState,
  IndicatorType,
  Integration,
  IntegrationCategory,
  IntegrationKind,
  IntegrationStatus,
  IntegrationSyncEvent,
  PlatformEvent,
  Sensitivity,
  User,
} from "@/lib/types";
import type { Prisma } from "@prisma/client";
import type {
  AuditEntry as PrismaAudit,
  Case as PrismaCase,
  Evidence as PrismaEvidence,
  Indicator as PrismaIndicator,
  Integration as PrismaIntegration,
  PlatformEvent as PrismaEvent,
  User as PrismaUser,
} from "@prisma/client";

const MAX_SYNC_EVENTS_PER_INTEGRATION = 100;

export interface IntegrationConfigPayload {
  category: IntegrationCategory;
  vendor: string;
  status: IntegrationStatus;
  pushIntervalSeconds?: number;
  pullIntervalSeconds?: number;
  lastPushAt?: string;
  pushCount24h: number;
  pullCount24h: number;
  errorCount24h: number;
  pushSeverityThreshold?: Integration["pushSeverityThreshold"];
  pushTlpCeiling?: Integration["pushTlpCeiling"];
  pushAction?: Integration["pushAction"];
  bypassCauseMapping?: Integration["bypassCauseMapping"];
  pollIntervalMinutes?: number;
  quotaUsedPct?: number;
  claimTypeMapping?: Integration["claimTypeMapping"];
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  syncEvents?: IntegrationSyncEvent[];
}

export interface CasePayload {
  collaboratorIds?: string[];
  observerIds?: string[];
  templateKind?: CaseTemplateKind;
  closedAt?: string;
  resolutionNote?: string;
  succeededByCaseId?: string;
  intelligenceRequirementIds: string[];
  summary: string;
  notes?: CaseNote[];
  actions?: CaseAction[];
  timeline?: CaseTimelineEntry[];
}

export function toIndicator(row: PrismaIndicator): Indicator {
  return {
    id: row.id,
    type: row.type as IndicatorType,
    value: row.value,
    state: row.state as IndicatorState,
    createdAt: row.createdAt.toISOString(),
    submittedBy: row.submittedBy,
    sensitivity: row.sensitivity as Sensitivity,
    activityClass: row.activityClass as ActivityClass,
    tags: row.tags,
    description: row.description ?? undefined,
    threatGroupIds: row.threatGroupIds,
    campaignIds: row.campaignIds,
    mitreTechniques: row.mitreTechniques.length > 0 ? row.mitreTechniques : undefined,
    internalObservation: row.internalObservation,
    internalObservationCount: row.internalObservationCount ?? undefined,
    isMassScanner: row.isMassScanner,
    expiresAt: row.expiresAt?.toISOString(),
    lastManualEnrichmentAt: row.lastManualEnrichmentAt?.toISOString(),
  };
}

export function indicatorCreateData(tenantId: string, indicator: Indicator) {
  return {
    id: indicator.id,
    tenantId,
    type: indicator.type,
    value: indicator.value,
    state: indicator.state,
    sensitivity: indicator.sensitivity,
    activityClass: indicator.activityClass,
    tags: indicator.tags,
    description: indicator.description ?? null,
    threatGroupIds: indicator.threatGroupIds,
    campaignIds: indicator.campaignIds,
    mitreTechniques: indicator.mitreTechniques ?? [],
    internalObservation: indicator.internalObservation,
    internalObservationCount: indicator.internalObservationCount ?? null,
    isMassScanner: indicator.isMassScanner,
    submittedBy: indicator.submittedBy,
    expiresAt: indicator.expiresAt ? new Date(indicator.expiresAt) : null,
    lastManualEnrichmentAt: indicator.lastManualEnrichmentAt
      ? new Date(indicator.lastManualEnrichmentAt)
      : null,
    createdAt: new Date(indicator.createdAt),
  };
}

export function indicatorUpdateData(indicator: Indicator) {
  return {
    state: indicator.state,
    tags: indicator.tags,
    description: indicator.description ?? null,
    threatGroupIds: indicator.threatGroupIds,
    campaignIds: indicator.campaignIds,
    mitreTechniques: indicator.mitreTechniques ?? [],
    internalObservation: indicator.internalObservation,
    internalObservationCount: indicator.internalObservationCount ?? null,
    isMassScanner: indicator.isMassScanner,
    expiresAt: indicator.expiresAt ? new Date(indicator.expiresAt) : null,
    lastManualEnrichmentAt: indicator.lastManualEnrichmentAt
      ? new Date(indicator.lastManualEnrichmentAt)
      : null,
  };
}

export function toEvidence(row: PrismaEvidence): Evidence {
  return {
    id: row.id,
    subjectId: row.subjectId,
    subjectKind: row.subjectKind as Evidence["subjectKind"],
    claimType: row.claimType as ClaimType,
    claimValue: row.claimValue,
    sourceId: row.sourceId,
    sourceConfidence: row.sourceConfidence,
    observedAt: row.observedAt.toISOString(),
    assertedAt: row.assertedAt.toISOString(),
    validUntil: row.validUntil?.toISOString(),
    supersedes: row.supersedes ?? undefined,
    isTransitive: row.isTransitive,
    bridgingEntityId: row.bridgingEntityId ?? undefined,
    rawArtifactRef: row.rawArtifactRef ?? undefined,
    chainOfCustody: row.chainOfCustody as unknown as ChainOfCustodyEntry[],
    signal: row.signal as Evidence["signal"],
  };
}

export function evidenceCreateData(tenantId: string, evidence: Evidence) {
  return {
    id: evidence.id,
    tenantId,
    subjectId: evidence.subjectId,
    subjectKind: evidence.subjectKind,
    claimType: evidence.claimType,
    claimValue: evidence.claimValue,
    sourceId: evidence.sourceId,
    sourceConfidence: evidence.sourceConfidence,
    observedAt: new Date(evidence.observedAt),
    assertedAt: new Date(evidence.assertedAt),
    validUntil: evidence.validUntil ? new Date(evidence.validUntil) : null,
    supersedes: evidence.supersedes ?? null,
    isTransitive: evidence.isTransitive,
    bridgingEntityId: evidence.bridgingEntityId ?? null,
    rawArtifactRef: evidence.rawArtifactRef ?? null,
    chainOfCustody: JSON.parse(JSON.stringify(evidence.chainOfCustody)) as Prisma.InputJsonValue,
    signal: evidence.signal,
  };
}

export function toPlatformEvent(row: PrismaEvent): PlatformEvent {
  return {
    id: row.id,
    at: row.at.toISOString(),
    kind: row.kind,
    actorId: row.actorId ?? undefined,
    scope: { kind: row.scopeKind as PlatformEvent["scope"]["kind"], id: row.scopeId },
    payload: row.payload,
  } as unknown as PlatformEvent;
}

export function platformEventCreateData(tenantId: string, event: PlatformEvent) {
  return {
    id: event.id,
    tenantId,
    kind: event.kind,
    at: new Date(event.at),
    actorId: event.actorId ?? null,
    scopeKind: event.scope.kind,
    scopeId: event.scope.id,
    payload: event.payload as object,
  };
}

export function toAuditEntry(row: PrismaAudit): AuditEntry {
  return {
    id: row.id,
    at: row.at.toISOString(),
    actorId: row.actorId,
    actorKind: row.actorKind as AuditEntry["actorKind"],
    action: row.action as AuditAction,
    resourceKind: row.resourceKind,
    resourceId: row.resourceId,
    justification: row.justification ?? undefined,
  };
}

export function auditCreateData(tenantId: string, entry: AuditEntry) {
  return {
    id: entry.id,
    tenantId,
    at: new Date(entry.at),
    actorId: entry.actorId,
    actorKind: entry.actorKind,
    action: entry.action,
    resourceKind: entry.resourceKind,
    resourceId: entry.resourceId,
    justification: entry.justification ?? null,
  };
}

export function toCase(row: PrismaCase): Case {
  const payload = row.payload as unknown as CasePayload;
  return {
    id: row.id,
    title: row.title,
    status: row.status as CaseStatus,
    severity: row.severity as CaseSeverity,
    assignedTo: row.assigneeId ?? "",
    collaboratorIds: payload.collaboratorIds,
    observerIds: payload.observerIds,
    templateKind: payload.templateKind,
    createdAt: row.createdAt.toISOString(),
    closedAt: payload.closedAt,
    resolutionNote: payload.resolutionNote,
    succeededByCaseId: payload.succeededByCaseId,
    intelligenceRequirementIds: payload.intelligenceRequirementIds ?? [],
    indicatorIds: row.indicatorIds,
    summary: payload.summary ?? "",
    notes: payload.notes,
    actions: payload.actions,
    timeline: payload.timeline,
  };
}

export function caseCreateData(tenantId: string, c: Case) {
  const payload: CasePayload = {
    collaboratorIds: c.collaboratorIds,
    observerIds: c.observerIds,
    templateKind: c.templateKind,
    closedAt: c.closedAt,
    resolutionNote: c.resolutionNote,
    succeededByCaseId: c.succeededByCaseId,
    intelligenceRequirementIds: c.intelligenceRequirementIds,
    summary: c.summary,
    notes: c.notes,
    actions: c.actions,
    timeline: c.timeline,
  };
  return {
    id: c.id,
    tenantId,
    title: c.title,
    status: c.status,
    severity: c.severity,
    indicatorIds: c.indicatorIds,
    assigneeId: c.assignedTo || null,
    payload: JSON.parse(JSON.stringify(payload)) as Prisma.InputJsonValue,
    createdAt: new Date(c.createdAt),
  };
}

export function caseUpdateData(c: Case) {
  const payload: CasePayload = {
    collaboratorIds: c.collaboratorIds,
    observerIds: c.observerIds,
    templateKind: c.templateKind,
    closedAt: c.closedAt,
    resolutionNote: c.resolutionNote,
    succeededByCaseId: c.succeededByCaseId,
    intelligenceRequirementIds: c.intelligenceRequirementIds,
    summary: c.summary,
    notes: c.notes,
    actions: c.actions,
    timeline: c.timeline,
  };
  return {
    title: c.title,
    status: c.status,
    severity: c.severity,
    indicatorIds: c.indicatorIds,
    assigneeId: c.assignedTo || null,
    payload: JSON.parse(JSON.stringify(payload)) as Prisma.InputJsonValue,
  };
}

function integrationConfigFromDomain(integration: Integration): IntegrationConfigPayload {
  return {
    category: integration.category,
    vendor: integration.vendor,
    status: integration.status,
    pushIntervalSeconds: integration.pushIntervalSeconds,
    pullIntervalSeconds: integration.pullIntervalSeconds,
    lastPushAt: integration.lastPushAt,
    pushCount24h: integration.pushCount24h,
    pullCount24h: integration.pullCount24h,
    errorCount24h: integration.errorCount24h,
    pushSeverityThreshold: integration.pushSeverityThreshold,
    pushTlpCeiling: integration.pushTlpCeiling,
    pushAction: integration.pushAction,
    bypassCauseMapping: integration.bypassCauseMapping,
    pollIntervalMinutes: integration.pollIntervalMinutes,
    quotaUsedPct: integration.quotaUsedPct,
    claimTypeMapping: integration.claimTypeMapping,
    createdAt: integration.createdAt,
    updatedAt: integration.updatedAt,
    createdBy: integration.createdBy,
  };
}

export function toIntegration(row: PrismaIntegration): Integration {
  const config = row.config as unknown as IntegrationConfigPayload;
  const status: IntegrationStatus = row.paused ? "paused" : config.status;
  return {
    id: row.id,
    kind: row.kind as IntegrationKind,
    category: config.category,
    displayName: row.displayName,
    vendor: config.vendor,
    status,
    authConfigured: row.authConfigured,
    pushIntervalSeconds: config.pushIntervalSeconds,
    pullIntervalSeconds: config.pullIntervalSeconds,
    lastPushAt: config.lastPushAt,
    lastPullAt: row.lastPullAt?.toISOString(),
    pushCount24h: config.pushCount24h ?? 0,
    pullCount24h: config.pullCount24h ?? 0,
    errorCount24h: config.errorCount24h ?? 0,
    pushSeverityThreshold: config.pushSeverityThreshold,
    pushTlpCeiling: config.pushTlpCeiling,
    pushAction: config.pushAction,
    bypassCauseMapping: config.bypassCauseMapping,
    workspaceId: row.workspaceId ?? undefined,
    pollIntervalMinutes: config.pollIntervalMinutes,
    quotaUsedPct: config.quotaUsedPct,
    claimTypeMapping: config.claimTypeMapping,
    createdAt: config.createdAt,
    updatedAt: config.updatedAt,
    createdBy: config.createdBy,
  };
}

export function integrationCreateData(tenantId: string, integration: Integration) {
  const config = integrationConfigFromDomain(integration);
  if (integration.status !== "paused") {
    config.status = integration.status;
  }
  return {
    id: integration.id,
    tenantId,
    kind: integration.kind,
    displayName: integration.displayName,
    authConfigured: integration.authConfigured,
    paused: integration.status === "paused",
    workspaceId: integration.workspaceId ?? null,
    config: JSON.parse(JSON.stringify(config)) as Prisma.InputJsonValue,
    lastPullAt: integration.lastPullAt ? new Date(integration.lastPullAt) : null,
    createdAt: new Date(integration.createdAt),
  };
}

export function integrationUpdateData(
  integration: Integration,
  opts?: { syncEvents?: IntegrationSyncEvent[] }
) {
  const config = integrationConfigFromDomain(integration);
  if (integration.status !== "paused") {
    config.status = integration.status;
  }
  if (opts?.syncEvents) {
    config.syncEvents = opts.syncEvents.slice(0, MAX_SYNC_EVENTS_PER_INTEGRATION);
  }
  return {
    kind: integration.kind,
    displayName: integration.displayName,
    authConfigured: integration.authConfigured,
    paused: integration.status === "paused",
    workspaceId: integration.workspaceId ?? null,
    config: JSON.parse(JSON.stringify(config)) as Prisma.InputJsonValue,
    lastPullAt: integration.lastPullAt ? new Date(integration.lastPullAt) : null,
  };
}

export function syncEventsFromConfig(config: IntegrationConfigPayload): IntegrationSyncEvent[] {
  return config.syncEvents ?? [];
}

export function mergeSyncEvents(
  existing: IntegrationSyncEvent[] | undefined,
  event: IntegrationSyncEvent
): IntegrationSyncEvent[] {
  return [event, ...(existing ?? [])].slice(0, MAX_SYNC_EVENTS_PER_INTEGRATION);
}

export function toUser(row: PrismaUser): User {
  return {
    id: row.id,
    fullName: row.fullName,
    email: row.email,
    role: row.role as User["role"],
    positionTitle: row.positionTitle ?? undefined,
    team: "",
    canSubmitIndicators: row.role === "admin",
  };
}

export function userUpdateData(patch: Pick<User, "fullName" | "positionTitle">) {
  return {
    fullName: patch.fullName,
    positionTitle: patch.positionTitle ?? null,
  };
}
