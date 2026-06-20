import { prisma } from "@/lib/db/client";
import type { TenantDataBundle } from "@/lib/tenant-bootstrap";
import { defaultTenantMeta } from "../config";
import {
  auditCreateData,
  caseCreateData,
  evidenceCreateData,
  indicatorCreateData,
  integrationCreateData,
  integrationUpdateData,
  platformEventCreateData,
  syncEventsFromConfig,
  toAuditEntry,
  toCase,
  toEvidence,
  toIndicator,
  toIntegration,
  toPlatformEvent,
  toServicePrincipal,
  toSavedSearch,
  toSource,
  toThreatGroup,
  toIntelligenceRequirement,
  toDisposition,
  toUser,
  toWatchlist,
  toWebhookSubscription,
  userCreateData,
  savedSearchCreateData,
  watchlistCreateData,
  threatGroupCreateData,
  sourceCreateData,
  intelligenceRequirementCreateData,
  dispositionCreateData,
  type IntegrationConfigPayload,
} from "../mappers";
import type { TenantCoreSnapshot } from "../types";

export async function ensureTenant(meta = defaultTenantMeta()) {
  return prisma.tenant.upsert({
    where: { id: meta.id },
    create: {
      id: meta.id,
      name: meta.name,
      subscriptionId: meta.subscriptionId,
      region: meta.region,
      features: {},
    },
    update: {
      name: meta.name,
      subscriptionId: meta.subscriptionId,
      region: meta.region,
    },
  });
}

export async function seedTenantUsers(tenantId: string, users: TenantDataBundle["users"]) {
  for (const user of users) {
    await prisma.user.upsert({
      where: { tenantId_email: { tenantId, email: user.email } },
      create: userCreateData(tenantId, user),
      update: {
        fullName: user.fullName,
        role: user.role,
        positionTitle: user.positionTitle ?? null,
        workspaceId: user.workspaceId ?? null,
        team: user.team ?? "",
        canRead: user.canRead !== false,
        canEdit: user.canEdit !== false,
        canSubmitIndicators:
          user.role === "admin" ? true : user.canSubmitIndicators === true,
      },
    });
  }
}

/** Replace persisted core entities from a tenant bundle (seed / reset). */
export async function replaceTenantCore(tenantId: string, bundle: TenantDataBundle) {
  await prisma.$transaction([
    prisma.evidence.deleteMany({ where: { tenantId } }),
    prisma.indicator.deleteMany({ where: { tenantId } }),
    prisma.case.deleteMany({ where: { tenantId } }),
    prisma.integration.deleteMany({ where: { tenantId } }),
    prisma.platformEvent.deleteMany({ where: { tenantId } }),
    prisma.auditEntry.deleteMany({ where: { tenantId } }),
    prisma.servicePrincipal.deleteMany({ where: { tenantId } }),
    prisma.webhookSubscription.deleteMany({ where: { tenantId } }),
    prisma.savedSearch.deleteMany({ where: { tenantId } }),
    prisma.watchlist.deleteMany({ where: { tenantId } }),
    prisma.threatGroup.deleteMany({ where: { tenantId } }),
    prisma.source.deleteMany({ where: { tenantId } }),
    prisma.intelligenceRequirement.deleteMany({ where: { tenantId } }),
    prisma.disposition.deleteMany({ where: { tenantId } }),
  ]);

  if (bundle.indicators.length > 0) {
    await prisma.indicator.createMany({
      data: bundle.indicators.map((i) => indicatorCreateData(tenantId, i)),
    });
  }
  if (bundle.evidence.length > 0) {
    await prisma.evidence.createMany({
      data: bundle.evidence.map((e) => evidenceCreateData(tenantId, e)),
    });
  }
  if (bundle.cases.length > 0) {
    await prisma.case.createMany({
      data: bundle.cases.map((c) => caseCreateData(tenantId, c)),
    });
  }
  if (bundle.integrations.length > 0) {
    const groupedSync = bundle.integrationSyncEvents.reduce<
      Record<string, typeof bundle.integrationSyncEvents>
    >((acc, event) => {
      (acc[event.integrationId] ??= []).push(event);
      return acc;
    }, {});

    for (const integration of bundle.integrations) {
      await prisma.integration.create({
        data: integrationCreateData(tenantId, integration),
      });
      const events = (groupedSync[integration.id] ?? []).sort((a, b) =>
        b.at.localeCompare(a.at)
      );
      if (events.length > 0) {
        await prisma.integration.update({
          where: { id: integration.id },
          data: integrationUpdateData(integration, { syncEvents: events }),
        });
      }
    }
  }
  if (bundle.events.length > 0) {
    await prisma.platformEvent.createMany({
      data: bundle.events.map((e) => platformEventCreateData(tenantId, e)),
    });
  }
  if (bundle.audit.length > 0) {
    await prisma.auditEntry.createMany({
      data: bundle.audit.map((a) => auditCreateData(tenantId, a)),
    });
  }
  if (bundle.savedSearches.length > 0) {
    await prisma.savedSearch.createMany({
      data: bundle.savedSearches.map((s) => savedSearchCreateData(tenantId, s)),
    });
  }
  if (bundle.watchlists.length > 0) {
    await prisma.watchlist.createMany({
      data: bundle.watchlists.map((w) => watchlistCreateData(tenantId, w)),
    });
  }
  if (bundle.threatGroups.length > 0) {
    await prisma.threatGroup.createMany({
      data: bundle.threatGroups.map((g) => threatGroupCreateData(tenantId, g)),
    });
  }
  if (bundle.sources.length > 0) {
    await prisma.source.createMany({
      data: bundle.sources.map((s) => sourceCreateData(tenantId, s)),
    });
  }
  if (bundle.intelligenceRequirements.length > 0) {
    await prisma.intelligenceRequirement.createMany({
      data: bundle.intelligenceRequirements.map((ir) =>
        intelligenceRequirementCreateData(tenantId, ir)
      ),
    });
  }
  if (bundle.dispositions.length > 0) {
    await prisma.disposition.createMany({
      data: bundle.dispositions.map((d) => dispositionCreateData(tenantId, d)),
    });
  }
}

export async function loadTenantCore(tenantId: string): Promise<TenantCoreSnapshot> {
  const [
    userRows,
    indicators,
    evidence,
    caseRows,
    integrationRows,
    events,
    audit,
    servicePrincipalRows,
    webhookRows,
    savedSearchRows,
    watchlistRows,
    threatGroupRows,
    sourceRows,
    intelligenceRequirementRows,
    dispositionRows,
  ] = await Promise.all([
    prisma.user.findMany({ where: { tenantId }, orderBy: { email: "asc" } }),
    prisma.indicator.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" } }),
    prisma.evidence.findMany({ where: { tenantId } }),
    prisma.case.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" } }),
    prisma.integration.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" } }),
    prisma.platformEvent.findMany({ where: { tenantId }, orderBy: { at: "desc" } }),
    prisma.auditEntry.findMany({ where: { tenantId }, orderBy: { at: "desc" } }),
    prisma.servicePrincipal.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" } }),
    prisma.webhookSubscription.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" } }),
    prisma.savedSearch.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" } }),
    prisma.watchlist.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" } }),
    prisma.threatGroup.findMany({ where: { tenantId }, orderBy: { id: "asc" } }),
    prisma.source.findMany({ where: { tenantId }, orderBy: { id: "asc" } }),
    prisma.intelligenceRequirement.findMany({ where: { tenantId }, orderBy: { id: "asc" } }),
    prisma.disposition.findMany({ where: { tenantId }, orderBy: { id: "asc" } }),
  ]);

  const integrationSyncEvents = integrationRows
    .flatMap((row) =>
      syncEventsFromConfig(row.config as unknown as IntegrationConfigPayload)
    )
    .sort((a, b) => b.at.localeCompare(a.at));

  return {
    users: userRows.map(toUser),
    indicators: indicators.map(toIndicator),
    evidence: evidence.map(toEvidence),
    cases: caseRows.map(toCase),
    integrations: integrationRows.map(toIntegration),
    integrationSyncEvents,
    events: events.map(toPlatformEvent),
    audit: audit.map(toAuditEntry),
    servicePrincipals: servicePrincipalRows.map(toServicePrincipal),
    webhooks: webhookRows.map(toWebhookSubscription),
    savedSearches: savedSearchRows.map(toSavedSearch),
    watchlists: watchlistRows.map(toWatchlist),
    threatGroups: threatGroupRows.map(toThreatGroup),
    sources: sourceRows.map(toSource),
    intelligenceRequirements: intelligenceRequirementRows.map(toIntelligenceRequirement),
    dispositions: dispositionRows.map(toDisposition),
  };
}
