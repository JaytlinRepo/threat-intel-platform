import type { Prisma } from "@prisma/client";
import { getDb, runInTransaction } from "@/lib/db/transaction-context";
import type { TenantDataBundle } from "@/lib/tenant-bootstrap";
import { defaultTenantMeta } from "../config";

/** Cap evidence rows loaded during full-tenant hydration (newest first). */
export const TENANT_EVIDENCE_HYDRATION_TAKE = 25_000;
/** Cap append-only platform events loaded during hydration (newest first). */
export const TENANT_PLATFORM_EVENT_HYDRATION_TAKE = 5_000;
/** Cap append-only audit entries loaded during hydration (newest first). */
export const TENANT_AUDIT_ENTRY_HYDRATION_TAKE = 5_000;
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
  toTenantAsset,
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
  tenantAssetUpsertData,
  workspaceCreateData,
  workspaceObservationUpsertData,
  campaignCreateData,
  vulnerabilityCreateData,
  indicatorCveLinkCreateData,
  toWorkspace,
  toWorkspaceObservation,
  toCampaign,
  toVulnerability,
  toIndicatorCveLink,
  type IntegrationConfigPayload,
} from "../mappers";
import type { TenantCoreSnapshot } from "../types";

export async function ensureTenant(meta = defaultTenantMeta()) {
  return getDb().tenant.upsert({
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
    await getDb().user.upsert({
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
  await runInTransaction(async (db) => {
    // Evidence DELETE is blocked unless the purge session flag is set.
    await db.$executeRaw`SELECT set_config('app.allow_evidence_purge', 'on', true)`;
    await db.sourceHistory.deleteMany({ where: { tenantId } });
    await db.evidence.deleteMany({ where: { tenantId } });
    await db.indicator.deleteMany({ where: { tenantId } });
    await db.case.deleteMany({ where: { tenantId } });
    await db.integration.deleteMany({ where: { tenantId } });
    await db.platformEvent.deleteMany({ where: { tenantId } });
    await db.auditEntry.deleteMany({ where: { tenantId } });
    await db.servicePrincipal.deleteMany({ where: { tenantId } });
    await db.webhookSubscription.deleteMany({ where: { tenantId } });
    await db.savedSearch.deleteMany({ where: { tenantId } });
    await db.watchlist.deleteMany({ where: { tenantId } });
    await db.threatGroup.deleteMany({ where: { tenantId } });
    await db.source.deleteMany({ where: { tenantId } });
    await db.intelligenceRequirement.deleteMany({ where: { tenantId } });
    await db.disposition.deleteMany({ where: { tenantId } });
    await db.tenantAsset.deleteMany({ where: { tenantId } });
    await db.workspaceObservation.deleteMany({ where: { tenantId } });
    await db.workspace.deleteMany({ where: { tenantId } });
    await db.campaign.deleteMany({ where: { tenantId } });
    await db.vulnerability.deleteMany({ where: { tenantId } });
    await db.indicatorCveLink.deleteMany({ where: { tenantId } });
  });

  if (bundle.indicators.length > 0) {
    await getDb().indicator.createMany({
      data: bundle.indicators.map((i) => indicatorCreateData(tenantId, i)),
    });
  }
  if (bundle.vulnerabilities.length > 0) {
    await getDb().vulnerability.createMany({
      data: bundle.vulnerabilities.map((v) => vulnerabilityCreateData(tenantId, v)),
      skipDuplicates: true,
    });
  }
  if (bundle.evidence.length > 0) {
    const indicatorEvidence = bundle.evidence.filter((e) => e.subjectKind === "indicator");
    if (indicatorEvidence.length > 0) {
      await getDb().evidence.createMany({
        data: indicatorEvidence.map((e) => evidenceCreateData(tenantId, e)),
      });
    }
  }
  if (bundle.cases.length > 0) {
    await getDb().case.createMany({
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
      await getDb().integration.create({
        data: integrationCreateData(tenantId, integration),
      });
      const events = (groupedSync[integration.id] ?? []).sort((a, b) =>
        b.at.localeCompare(a.at)
      );
      if (events.length > 0) {
        await getDb().integration.update({
          where: { id: integration.id },
          data: integrationUpdateData(integration, { syncEvents: events }),
        });
      }
    }
  }
  if (bundle.events.length > 0) {
    await getDb().platformEvent.createMany({
      data: bundle.events.map((e) => platformEventCreateData(tenantId, e)),
    });
  }
  if (bundle.audit.length > 0) {
    await getDb().auditEntry.createMany({
      data: bundle.audit.map((a) => auditCreateData(tenantId, a)),
    });
  }
  if (bundle.savedSearches.length > 0) {
    await getDb().savedSearch.createMany({
      data: bundle.savedSearches.map((s) => savedSearchCreateData(tenantId, s)),
    });
  }
  if (bundle.watchlists.length > 0) {
    await getDb().watchlist.createMany({
      data: bundle.watchlists.map((w) => watchlistCreateData(tenantId, w)),
    });
  }
  if (bundle.threatGroups.length > 0) {
    await getDb().threatGroup.createMany({
      data: bundle.threatGroups.map((g) => threatGroupCreateData(tenantId, g)),
    });
  }
  if (bundle.sources.length > 0) {
    await getDb().source.createMany({
      data: bundle.sources.map((s) => sourceCreateData(tenantId, s)),
    });
    const seededAt = new Date();
    await getDb().sourceHistory.createMany({
      data: bundle.sources.map((source) => ({
        id: `sh_seed_${tenantId}_${source.id}`,
        tenantId,
        sourceId: source.id,
        payload: JSON.parse(JSON.stringify(source)) as Prisma.InputJsonValue,
        effectiveFrom: seededAt,
        reason: "seed",
      })),
      skipDuplicates: true,
    });
  }
  if (bundle.intelligenceRequirements.length > 0) {
    await getDb().intelligenceRequirement.createMany({
      data: bundle.intelligenceRequirements.map((ir) =>
        intelligenceRequirementCreateData(tenantId, ir)
      ),
    });
  }
  if (bundle.dispositions.length > 0) {
    await getDb().disposition.createMany({
      data: bundle.dispositions.map((d) => dispositionCreateData(tenantId, d)),
    });
  }
  if (bundle.tenantAssets.length > 0) {
    for (const asset of bundle.tenantAssets) {
      await getDb().tenantAsset.upsert({
        where: {
          tenantId_id: {
            tenantId,
            id: asset.id,
          },
        },
        create: tenantAssetUpsertData(tenantId, asset),
        update: tenantAssetUpsertData(tenantId, asset),
      });
    }
  }
  if (bundle.workspaces.length > 0) {
    await getDb().workspace.createMany({
      data: bundle.workspaces.map((w) => workspaceCreateData(tenantId, w)),
      skipDuplicates: true,
    });
  }
  if (bundle.workspaceObservations.length > 0) {
    for (const observation of bundle.workspaceObservations) {
      await getDb().workspaceObservation.upsert({
        where: {
          tenantId_workspaceId_indicatorType_indicatorValue_integrationId: {
            tenantId,
            workspaceId: observation.workspaceId,
            indicatorType: observation.indicatorType,
            indicatorValue: observation.indicatorValue,
            integrationId: observation.integrationId ?? "",
          },
        },
        create: workspaceObservationUpsertData(tenantId, observation),
        update: workspaceObservationUpsertData(tenantId, observation),
      });
    }
  }
  if (bundle.campaigns.length > 0) {
    await getDb().campaign.createMany({
      data: bundle.campaigns.map((c) => campaignCreateData(tenantId, c)),
      skipDuplicates: true,
    });
  }
  if (bundle.indicatorCveLinks.length > 0) {
    await getDb().indicatorCveLink.createMany({
      data: bundle.indicatorCveLinks.map((link) => indicatorCveLinkCreateData(tenantId, link)),
      skipDuplicates: true,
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
    tenantAssetRows,
    workspaceRows,
    workspaceObservationRows,
    campaignRows,
    vulnerabilityRows,
    indicatorCveLinkRows,
  ] = await Promise.all([
    getDb().user.findMany({ where: { tenantId }, orderBy: { email: "asc" } }),
    getDb().indicator.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" } }),
    getDb().evidence.findMany({
      where: { tenantId },
      orderBy: [{ assertedAt: "desc" }, { id: "asc" }],
      take: TENANT_EVIDENCE_HYDRATION_TAKE,
    }),
    getDb().case.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" } }),
    getDb().integration.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" } }),
    getDb().platformEvent.findMany({
      where: { tenantId },
      orderBy: { at: "desc" },
      take: TENANT_PLATFORM_EVENT_HYDRATION_TAKE,
    }),
    getDb().auditEntry.findMany({
      where: { tenantId },
      orderBy: { at: "desc" },
      take: TENANT_AUDIT_ENTRY_HYDRATION_TAKE,
    }),
    getDb().servicePrincipal.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" } }),
    getDb().webhookSubscription.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" } }),
    getDb().savedSearch.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" } }),
    getDb().watchlist.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" } }),
    getDb().threatGroup.findMany({ where: { tenantId }, orderBy: { id: "asc" } }),
    getDb().source.findMany({ where: { tenantId }, orderBy: { id: "asc" } }),
    getDb().intelligenceRequirement.findMany({ where: { tenantId }, orderBy: { id: "asc" } }),
    getDb().disposition.findMany({ where: { tenantId }, orderBy: { id: "asc" } }),
    getDb().tenantAsset.findMany({ where: { tenantId }, orderBy: { name: "asc" } }),
    getDb().workspace.findMany({ where: { tenantId }, orderBy: { name: "asc" } }),
    getDb().workspaceObservation.findMany({ where: { tenantId }, orderBy: { lastObservedAt: "desc" } }),
    getDb().campaign.findMany({ where: { tenantId }, orderBy: { id: "asc" } }),
    getDb().vulnerability.findMany({ where: { tenantId }, orderBy: { id: "asc" } }),
    getDb().indicatorCveLink.findMany({ where: { tenantId }, orderBy: { id: "asc" } }),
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
    tenantAssets: tenantAssetRows.map(toTenantAsset),
    workspaces: workspaceRows.map(toWorkspace),
    workspaceObservations: workspaceObservationRows.map(toWorkspaceObservation),
    campaigns: campaignRows.map(toCampaign),
    vulnerabilities: vulnerabilityRows.map(toVulnerability),
    indicatorCveLinks: indicatorCveLinkRows.map(toIndicatorCveLink),
  };
}
