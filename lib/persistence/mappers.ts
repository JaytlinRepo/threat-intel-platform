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
  Campaign,
  Disposition,
  Evidence,
  Indicator,
  IndicatorCveLink,
  IndicatorState,
  IndicatorType,
  Integration,
  IntegrationCategory,
  IntegrationKind,
  IntegrationStatus,
  IntegrationSyncEvent,
  PlatformEvent,
  Sensitivity,
  ServicePrincipal,
  SavedSearch,
  Source,
  ThreatGroup,
  IntelligenceRequirement,
  TenantAsset,
  User,
  Vulnerability,
  Watchlist,
  WebhookEventType,
  WebhookSubscription,
  Workspace,
  WorkspaceObservation,
} from "@/lib/types";
import { canonicalizeIndicator } from "@/lib/indicator-normalize";
import { Prisma } from "@prisma/client";
import type {
  AuditEntry as PrismaAudit,
  Campaign as PrismaCampaign,
  Case as PrismaCase,
  Disposition as PrismaDisposition,
  Evidence as PrismaEvidence,
  Indicator as PrismaIndicator,
  IndicatorCveLink as PrismaIndicatorCveLink,
  Integration as PrismaIntegration,
  IntelligenceRequirement as PrismaIntelligenceRequirement,
  PlatformEvent as PrismaEvent,
  ServicePrincipal as PrismaServicePrincipal,
  SavedSearch as PrismaSavedSearch,
  Source as PrismaSource,
  TenantAsset as PrismaTenantAsset,
  ThreatGroup as PrismaThreatGroup,
  User as PrismaUser,
  Vulnerability as PrismaVulnerability,
  Watchlist as PrismaWatchlist,
  WebhookSubscription as PrismaWebhook,
  Workspace as PrismaWorkspace,
  WorkspaceObservation as PrismaWorkspaceObservation,
} from "@prisma/client";

const MAX_SYNC_EVENTS_PER_INTEGRATION = 100;

export interface IntegrationConfigPayload {
  category: IntegrationCategory;
  vendor: string;
  status: IntegrationStatus;
  pushIntervalSeconds?: number;
  pullIntervalSeconds?: number;
  lastPushAt?: string;
  rateLimitedUntil?: string;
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
  return canonicalizeIndicator({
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
    deletedAt: row.deletedAt?.toISOString(),
  });
}

export function indicatorCreateData(tenantId: string, indicator: Indicator) {
  const canonical = canonicalizeIndicator(indicator);
  return {
    id: canonical.id,
    tenantId,
    type: canonical.type,
    value: canonical.value,
    state: canonical.state,
    sensitivity: canonical.sensitivity,
    activityClass: canonical.activityClass,
    tags: canonical.tags,
    description: canonical.description ?? null,
    threatGroupIds: canonical.threatGroupIds,
    campaignIds: canonical.campaignIds,
    mitreTechniques: canonical.mitreTechniques ?? [],
    internalObservation: canonical.internalObservation,
    internalObservationCount: canonical.internalObservationCount ?? null,
    isMassScanner: canonical.isMassScanner,
    submittedBy: canonical.submittedBy,
    expiresAt: canonical.expiresAt ? new Date(canonical.expiresAt) : null,
    lastManualEnrichmentAt: canonical.lastManualEnrichmentAt
      ? new Date(canonical.lastManualEnrichmentAt)
      : null,
    deletedAt: canonical.deletedAt ? new Date(canonical.deletedAt) : null,
    createdAt: new Date(canonical.createdAt),
  };
}

export function indicatorUpdateData(
  indicator: Indicator,
  options?: { persistCanonicalValue?: boolean }
) {
  const canonical = canonicalizeIndicator(indicator);
  const data = {
    state: canonical.state,
    sensitivity: canonical.sensitivity,
    activityClass: canonical.activityClass,
    tags: canonical.tags,
    description: canonical.description ?? null,
    threatGroupIds: canonical.threatGroupIds,
    campaignIds: canonical.campaignIds,
    mitreTechniques: canonical.mitreTechniques ?? [],
    internalObservation: canonical.internalObservation,
    internalObservationCount: canonical.internalObservationCount ?? null,
    isMassScanner: canonical.isMassScanner,
    expiresAt: canonical.expiresAt ? new Date(canonical.expiresAt) : null,
    lastManualEnrichmentAt: canonical.lastManualEnrichmentAt
      ? new Date(canonical.lastManualEnrichmentAt)
      : null,
    deletedAt: canonical.deletedAt ? new Date(canonical.deletedAt) : null,
  };
  if (options?.persistCanonicalValue) {
    return { ...data, value: canonical.value };
  }
  return data;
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
    retractedAt: row.retractedAt?.toISOString(),
    retractedBy: row.retractedBy ?? undefined,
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
    retractedAt: evidence.retractedAt ? new Date(evidence.retractedAt) : null,
    retractedBy: evidence.retractedBy ?? null,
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
    sourceIp: row.sourceIp ?? undefined,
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
    sourceIp: entry.sourceIp ?? null,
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
    rateLimitedUntil: integration.rateLimitedUntil,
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
    rateLimitedUntil: config.rateLimitedUntil,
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
    tenantId: row.tenantId,
    fullName: row.fullName,
    email: row.email,
    role: row.role as User["role"],
    positionTitle: row.positionTitle ?? undefined,
    team: row.team || "",
    canRead: row.canRead,
    canEdit: row.canEdit,
    canSubmitIndicators: row.role === "admin" ? true : row.canSubmitIndicators,
    canAccessDemoLogin: row.canAccessDemoLogin === true,
    canPublishBlog: row.canPublishBlog === true,
  };
}

export function userCreateData(tenantId: string, user: User) {
  return {
    id: user.id,
    tenantId,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    positionTitle: user.positionTitle ?? null,
    workspaceId: user.workspaceId ?? null,
    team: user.team ?? "",
    canRead: user.canRead !== false,
    canEdit: user.canEdit !== false,
    canSubmitIndicators:
      user.role === "admin" ? true : user.canSubmitIndicators === true,
    canPublishBlog: user.canPublishBlog === true,
  };
}

export function userPermissionsUpdateData(
  patch: Partial<Pick<User, "canRead" | "canEdit" | "canSubmitIndicators">>
) {
  const data: Record<string, boolean> = {};
  if (patch.canRead !== undefined) data.canRead = patch.canRead;
  if (patch.canEdit !== undefined) data.canEdit = patch.canEdit;
  if (patch.canSubmitIndicators !== undefined) {
    data.canSubmitIndicators = patch.canSubmitIndicators;
  }
  return data;
}

export function toServicePrincipal(row: PrismaServicePrincipal): ServicePrincipal {
  return {
    id: row.id,
    name: row.name,
    purpose: row.purpose,
    role: row.role as ServicePrincipal["role"],
    status: row.status as ServicePrincipal["status"],
    createdAt: row.createdAt.toISOString(),
    createdBy: row.createdBy,
    expiresAt: row.expiresAt?.toISOString(),
    lastUsedAt: row.lastUsedAt?.toISOString(),
    lastUsedIp: row.lastUsedIp ?? undefined,
    secretRotatedAt: row.secretRotatedAt?.toISOString(),
    callsLast7d: row.callsLast7d,
  };
}

export function servicePrincipalCreateData(
  tenantId: string,
  sp: ServicePrincipal,
  secretHash?: string
) {
  return {
    id: sp.id,
    tenantId,
    name: sp.name,
    purpose: sp.purpose,
    role: sp.role,
    status: sp.status,
    createdBy: sp.createdBy,
    expiresAt: sp.expiresAt ? new Date(sp.expiresAt) : null,
    lastUsedAt: sp.lastUsedAt ? new Date(sp.lastUsedAt) : null,
    lastUsedIp: sp.lastUsedIp ?? null,
    secretRotatedAt: sp.secretRotatedAt ? new Date(sp.secretRotatedAt) : null,
    callsLast7d: sp.callsLast7d,
    secretHash: secretHash ?? null,
  };
}

export function toWebhookSubscription(row: PrismaWebhook): WebhookSubscription {
  return {
    id: row.id,
    name: row.name,
    url: row.url,
    events: row.events as WebhookEventType[],
    status: row.status as WebhookSubscription["status"],
    createdAt: row.createdAt.toISOString(),
    createdBy: row.createdBy,
    lastDeliveredAt: row.lastDeliveredAt?.toISOString(),
    deliveriesLast24h: row.deliveriesLast24h,
    failuresLast24h: row.failuresLast24h,
    signingSecretSet: Boolean(row.signingSecretHash),
  };
}

export function webhookCreateData(
  tenantId: string,
  hook: WebhookSubscription,
  signingSecretHash: string
) {
  return {
    id: hook.id,
    tenantId,
    name: hook.name,
    url: hook.url,
    events: hook.events,
    status: hook.status,
    createdBy: hook.createdBy,
    lastDeliveredAt: hook.lastDeliveredAt ? new Date(hook.lastDeliveredAt) : null,
    deliveriesLast24h: hook.deliveriesLast24h,
    failuresLast24h: hook.failuresLast24h,
    signingSecretHash,
  };
}

export function userUpdateData(patch: Pick<User, "fullName" | "positionTitle">) {
  return {
    fullName: patch.fullName,
    positionTitle: patch.positionTitle ?? null,
  };
}

export function toSavedSearch(row: PrismaSavedSearch): SavedSearch {
  return {
    id: row.id,
    name: row.name,
    scope: (row.scope as SavedSearch["scope"]) ?? "personal",
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    naturalLanguage: row.naturalLanguage ?? undefined,
    query: row.query as SavedSearch["query"],
  };
}

export function savedSearchCreateData(tenantId: string, search: SavedSearch) {
  return {
    id: search.id,
    tenantId,
    name: search.name,
    scope: search.scope ?? "personal",
    createdBy: search.createdBy,
    naturalLanguage: search.naturalLanguage ?? null,
    query: search.query as Prisma.InputJsonValue,
    createdAt: new Date(search.createdAt),
  };
}

export function toWatchlist(row: PrismaWatchlist): Watchlist {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? undefined,
    scope: (row.scope as Watchlist["scope"]) ?? "personal",
    values: row.values,
    naturalLanguage: row.naturalLanguage ?? undefined,
    query: row.query ? (row.query as Watchlist["query"]) : undefined,
    savedSearchId: row.savedSearchId ?? undefined,
    matchThresholdScore: row.matchThresholdScore ?? undefined,
    lastAcknowledgedAt: row.lastAcknowledgedAt?.toISOString(),
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
  };
}

export function watchlistCreateData(tenantId: string, watchlist: Watchlist) {
  return {
    id: watchlist.id,
    tenantId,
    name: watchlist.name,
    description: watchlist.description ?? null,
    scope: watchlist.scope ?? "personal",
    values: watchlist.values,
    naturalLanguage: watchlist.naturalLanguage ?? null,
    query: watchlist.query
      ? (watchlist.query as Prisma.InputJsonValue)
      : Prisma.DbNull,
    savedSearchId: watchlist.savedSearchId ?? null,
    matchThresholdScore: watchlist.matchThresholdScore ?? null,
    lastAcknowledgedAt: watchlist.lastAcknowledgedAt
      ? new Date(watchlist.lastAcknowledgedAt)
      : null,
    createdBy: watchlist.createdBy,
    createdAt: new Date(watchlist.createdAt),
  };
}

function entityPayload<T>(entity: T): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(entity)) as Prisma.InputJsonValue;
}

export function toThreatGroup(row: PrismaThreatGroup): ThreatGroup {
  const data = row.payload as unknown as ThreatGroup;
  return { ...data, id: row.id };
}

export function threatGroupCreateData(tenantId: string, group: ThreatGroup) {
  return {
    id: group.id,
    tenantId,
    payload: entityPayload(group),
  };
}

export function threatGroupUpdateData(group: ThreatGroup) {
  return { payload: entityPayload(group) };
}

export function toSource(row: PrismaSource): Source {
  const data = row.payload as unknown as Source;
  return { ...data, id: row.id };
}

export function sourceCreateData(tenantId: string, source: Source) {
  return {
    id: source.id,
    tenantId,
    payload: entityPayload(source),
  };
}

export function sourceUpdateData(source: Source) {
  return { payload: entityPayload(source) };
}

export function toIntelligenceRequirement(
  row: PrismaIntelligenceRequirement
): IntelligenceRequirement {
  const data = row.payload as unknown as IntelligenceRequirement;
  return { ...data, id: row.id };
}

export function intelligenceRequirementCreateData(
  tenantId: string,
  ir: IntelligenceRequirement
) {
  return {
    id: ir.id,
    tenantId,
    payload: entityPayload(ir),
  };
}

export function intelligenceRequirementUpdateData(ir: IntelligenceRequirement) {
  return { payload: entityPayload(ir) };
}

export function toDisposition(row: PrismaDisposition): Disposition {
  const data = row.payload as unknown as Disposition;
  return { ...data, id: row.id };
}

export function dispositionCreateData(tenantId: string, disposition: Disposition) {
  return {
    id: disposition.id,
    tenantId,
    payload: entityPayload(disposition),
  };
}

export function toTenantAsset(row: PrismaTenantAsset): TenantAsset {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind as TenantAsset["kind"],
    exposure: row.exposure as TenantAsset["exposure"],
    criticality: row.criticality as TenantAsset["criticality"],
    businessService: row.businessService,
    matchKeys: row.matchKeys,
  };
}

export function tenantAssetUpsertData(
  tenantId: string,
  asset: TenantAsset,
  meta?: { externalSource?: string; externalId?: string }
) {
  return {
    id: asset.id,
    tenantId,
    name: asset.name,
    kind: asset.kind,
    exposure: asset.exposure,
    criticality: asset.criticality,
    businessService: asset.businessService,
    matchKeys: asset.matchKeys,
    externalSource: meta?.externalSource ?? null,
    externalId: meta?.externalId ?? null,
  };
}

export function toWorkspace(row: PrismaWorkspace): Workspace {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    active: row.active,
  };
}

export function workspaceCreateData(tenantId: string, workspace: Workspace) {
  return {
    id: workspace.id,
    tenantId,
    name: workspace.name,
    slug: workspace.slug,
    active: workspace.active,
  };
}

export function toWorkspaceObservation(row: PrismaWorkspaceObservation): WorkspaceObservation {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    indicatorType: row.indicatorType as WorkspaceObservation["indicatorType"],
    indicatorValue: row.indicatorValue,
    observed: row.observed,
    encounterCount: row.encounterCount,
    firstObservedAt: row.firstObservedAt?.toISOString(),
    lastObservedAt: row.lastObservedAt?.toISOString(),
    dispositionOutcome: (row.dispositionOutcome ?? undefined) as WorkspaceObservation["dispositionOutcome"],
    integrationId: row.integrationId || undefined,
    sourceId: row.sourceId ?? undefined,
  };
}

export function workspaceObservationUpsertData(
  tenantId: string,
  observation: WorkspaceObservation
) {
  return {
    id: observation.id,
    tenantId,
    workspaceId: observation.workspaceId,
    indicatorType: observation.indicatorType,
    indicatorValue: observation.indicatorValue,
    observed: observation.observed,
    encounterCount: observation.encounterCount,
    firstObservedAt: observation.firstObservedAt ? new Date(observation.firstObservedAt) : null,
    lastObservedAt: observation.lastObservedAt ? new Date(observation.lastObservedAt) : null,
    dispositionOutcome: observation.dispositionOutcome ?? null,
    integrationId: observation.integrationId ?? "",
    sourceId: observation.sourceId ?? null,
  };
}

export function toCampaign(row: PrismaCampaign): Campaign {
  const data = row.payload as unknown as Campaign;
  return { ...data, id: row.id };
}

export function campaignCreateData(tenantId: string, campaign: Campaign) {
  return {
    id: campaign.id,
    tenantId,
    payload: entityPayload(campaign),
  };
}

export function toVulnerability(row: PrismaVulnerability): Vulnerability {
  const data = row.payload as unknown as Vulnerability;
  return { ...data, id: row.id };
}

export function vulnerabilityCreateData(tenantId: string, vulnerability: Vulnerability) {
  return {
    id: vulnerability.id,
    tenantId,
    payload: entityPayload(vulnerability),
  };
}

export function toIndicatorCveLink(row: PrismaIndicatorCveLink): IndicatorCveLink {
  const data = row.payload as unknown as IndicatorCveLink;
  return { ...data, id: row.id };
}

export function indicatorCveLinkCreateData(tenantId: string, link: IndicatorCveLink) {
  return {
    id: link.id,
    tenantId,
    cveId: link.cveId,
    payload: entityPayload(link),
  };
}
