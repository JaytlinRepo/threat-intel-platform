/**
 * Promote VendorEnrichmentCache IOCs into the enterprise-dev tenant so
 * Platform MCP tools have real inventory that scores like Lookup.
 *
 * Usage:
 *   CONFIRM_PRODUCTION=I_UNDERSTAND set -a && \
 *     eval "$(CONFIRM_PRODUCTION=I_UNDERSTAND node scripts/load-env-file.mjs .env.company.production.local)" && set +a && \
 *     npx tsx scripts/seed-enterprise-dev-from-vendor-cache.ts
 */
import { createHash } from "node:crypto";
import { prisma } from "../lib/db/client";
import { withAuthEmailContext, withTenantContext } from "../lib/db/tenant-context";
import { getDb } from "../lib/db/transaction-context";
import type { NormalizedClaim } from "../lib/connectors/types";
import { mergeEnrichmentHints } from "../lib/enrichment/apply";
import { claimsToEvidence, kindFromClaimExternalId } from "../lib/enrichment/evidence";
import type { EnrichmentResult, EnrichmentSourceResult } from "../lib/enrichment/types";
import {
  inferActivityFromEnrichment,
  inferMitreTechniquesFromEnrichment,
} from "../lib/ide/mitre-infer";
import { sourceIdForKind } from "../lib/integration-catalog";
import {
  evidenceCreateData,
  indicatorCreateData,
  indicatorUpdateData,
  sourceCreateData,
} from "../lib/persistence/mappers";
import { buildCorpusHitClaim } from "../lib/platform-corpus/claims";
import { lookupCorpusMember } from "../lib/platform-corpus/repository";
import { tryResolveCorpusEnrichment } from "../lib/platform-corpus/resolve";
import type { PlatformCorpusId } from "../lib/platform-corpus/types";
import { seedSources } from "../lib/seed";
import { knownInfrastructure } from "../lib/special-use-classification";
import type { Indicator, IndicatorType, IntegrationKind, Source } from "../lib/types";

const EMAIL = "enterprise-dev@intellescope.io";
const LIMIT = 12;
const CORPUS_KINDS: IntegrationKind[] = ["tor_exit", "abuse_ch", "openphish"];

function stableIndicatorId(tenantId: string, type: string, value: string): string {
  const digest = createHash("sha256")
    .update(`${tenantId}|${type}|${value}`)
    .digest("hex")
    .slice(0, 16);
  return `ind_cache_${digest}`;
}

function tenantEvidenceId(tenantId: string, evidenceId: string): string {
  const digest = createHash("sha256").update(tenantId).digest("hex").slice(0, 8);
  return `ev_${digest}_${evidenceId.replace(/^ev_/, "")}`;
}

function namespaceSource(tenantId: string, source: Source): Source {
  const prefix = `${tenantId}__`;
  return {
    ...source,
    id: `${prefix}${source.id}`,
    agreementWith: Object.fromEntries(
      Object.entries(source.agreementWith ?? {}).map(([peerId, weight]) => [
        `${prefix}${peerId}`,
        weight,
      ])
    ),
  };
}

function enrichmentFromClaims(
  type: IndicatorType,
  value: string,
  claimsByKind: Map<IntegrationKind, NormalizedClaim[]>
): EnrichmentResult {
  const sources: EnrichmentSourceResult[] = [];
  const claims: NormalizedClaim[] = [];
  for (const [kind, kindClaims] of claimsByKind) {
    if (kindClaims.length === 0) continue;
    claims.push(...kindClaims);
    sources.push({
      kind,
      displayName: kind,
      vendor: kind,
      status: "success",
      claims: kindClaims,
    });
  }
  return {
    indicatorType: type,
    indicatorValue: value,
    sources,
    claims,
    filledClaimTypes: [...new Set(claims.map((c) => c.claimType))],
    durationMs: 0,
    fromVendorLibrary: true,
  };
}

async function resolveCorpusClaimsAllowingStale(input: {
  kind: IntegrationKind;
  indicatorType: IndicatorType;
  indicatorValue: string;
  /** Align corpus claim clocks to the vendor bag so they don't age-decay sibling claims. */
  alignAssertedAt?: string;
}): Promise<NormalizedClaim[]> {
  const live = await tryResolveCorpusEnrichment(input);
  const align = (claims: NormalizedClaim[]): NormalizedClaim[] => {
    if (!input.alignAssertedAt) return claims;
    return claims.map((claim) => ({
      ...claim,
      assertedAt: input.alignAssertedAt!,
      // Keep membership observation at snapshot time in the summary; scoring
      // recency should match the vendor pull Lookup scored against.
      observedAt: input.alignAssertedAt!,
    }));
  };
  if (live?.status === "success" && live.claims.length > 0) {
    return align(live.claims);
  }

  const corpusId = input.kind as PlatformCorpusId;
  if (corpusId !== "tor_exit" && corpusId !== "openphish") return [];

  const hit = await lookupCorpusMember({
    corpusId,
    valueKind: input.indicatorType,
    value: input.indicatorValue,
  });
  if (!hit?.present) return [];
  return align([
    buildCorpusHitClaim({
      corpusId,
      indicatorType: input.indicatorType,
      indicatorValue: input.indicatorValue,
      snapshottedAt: hit.snapshottedAt,
      memberCount: hit.memberCount,
      firstSeen: hit.firstSeen,
      metadata: hit.metadata,
    }),
  ]);
}

function activityClassForPromotion(
  type: IndicatorType,
  value: string,
  enrichment: EnrichmentResult,
  inferred: Indicator["activityClass"],
  tags: string[]
): Indicator["activityClass"] {
  // Platform-only heuristics — do not change Lookup's mitre-infer.
  const haystack = [
    ...enrichment.claims.map((c) => c.claimSummary),
    ...tags,
  ]
    .join(" ")
    .toLowerCase();

  // Known critical infra (public resolvers, NTP, …) and vendor-whitelisted /
  // CDN-shared hosts accumulate abuse reports as collateral. Score ceilings
  // already suppress severity; abstain on activity class so PIRs on
  // activity_class_in:scanning don't pull Google DNS into the queue.
  if (knownInfrastructure(type, value) != null) return "unknown";
  if (/\bwhitelisted\b|content-delivery-network|\bcdn\b/i.test(haystack)) {
    return "unknown";
  }

  // Tor exits: shared dual-use infra. AbuseIPDB brute/phish categories describe
  // traffic through the exit, not adversary-controlled harvesting. Prefer
  // scanning over credential_harvesting / phishing_infrastructure.
  if (/\btor[\s-]?exit\b|present in tor project exit list/i.test(haystack)) {
    return "scanning";
  }

  return inferred;
}

async function main() {
  if (!process.env.DATABASE_URL?.trim()) {
    throw new Error("DATABASE_URL is required");
  }

  const user = await withAuthEmailContext(EMAIL, () =>
    prisma.user.findFirst({
      where: { email: { equals: EMAIL, mode: "insensitive" } },
      select: { id: true, tenantId: true },
    })
  );
  if (!user) throw new Error(`No user for ${EMAIL}`);
  const tenantId = user.tenantId;
  const actorId = user.id;

  const cacheRows = await prisma.vendorEnrichmentCache.findMany({
    orderBy: { fetchedAt: "desc" },
  });

  type Group = {
    indicatorType: string;
    indicatorValue: string;
    rows: typeof cacheRows;
    preferLookup: boolean;
  };
  const byValue = new Map<string, Group>();
  for (const row of cacheRows) {
    const key = `${row.indicatorType}|${row.indicatorValue}`;
    const preferLookup = Boolean(row.lastFetchedByTenantId?.startsWith("tenant_ide_"));
    const existing = byValue.get(key);
    if (!existing) {
      byValue.set(key, {
        indicatorType: row.indicatorType,
        indicatorValue: row.indicatorValue,
        rows: [row],
        preferLookup,
      });
    } else {
      existing.rows.push(row);
      if (preferLookup) existing.preferLookup = true;
    }
  }

  const groups = [...byValue.values()]
    .sort((a, b) => Number(b.preferLookup) - Number(a.preferLookup))
    .slice(0, LIMIT);

  if (groups.length === 0) {
    console.log("VendorEnrichmentCache is empty — nothing to promote.");
    return;
  }

  console.log(`Promoting ${groups.length} IOCs from VendorEnrichmentCache → ${tenantId}`);

  // Resolve corpus outside the write transaction (DB + TTL checks).
  type Prepared = {
    type: IndicatorType;
    value: string;
    enrichment: EnrichmentResult;
    allClaims: NormalizedClaim[];
    activityClass: Indicator["activityClass"];
    techniqueIds: string[];
  };
  const prepared: Prepared[] = [];
  for (const group of groups) {
    const type = group.indicatorType as IndicatorType;
    const value = group.indicatorValue;
    const claimsByKind = new Map<IntegrationKind, NormalizedClaim[]>();
    for (const row of group.rows) {
      const kind = row.kind as IntegrationKind;
      const claims = Array.isArray(row.claims)
        ? (row.claims as unknown as NormalizedClaim[])
        : [];
      const bucket = claimsByKind.get(kind) ?? [];
      bucket.push(...claims);
      claimsByKind.set(kind, bucket);
    }
    let vendorMaxAssertedMs = 0;
    for (const kindClaims of claimsByKind.values()) {
      for (const claim of kindClaims) {
        const t = Date.parse(claim.assertedAt);
        if (Number.isFinite(t) && t > vendorMaxAssertedMs) vendorMaxAssertedMs = t;
      }
    }
    const alignAssertedAt =
      vendorMaxAssertedMs > 0 ? new Date(vendorMaxAssertedMs).toISOString() : undefined;
    for (const kind of CORPUS_KINDS) {
      const corpusClaims = await resolveCorpusClaimsAllowingStale({
        kind,
        indicatorType: type,
        indicatorValue: value,
        alignAssertedAt,
      });
      if (corpusClaims.length === 0) continue;
      const bucket = claimsByKind.get(kind) ?? [];
      bucket.push(...corpusClaims);
      claimsByKind.set(kind, bucket);
    }
    const enrichment = enrichmentFromClaims(type, value, claimsByKind);
    const mitre = inferMitreTechniquesFromEnrichment(enrichment);
    const allClaims = enrichment.claims.filter((c) => kindFromClaimExternalId(c.externalId));
    const hintTags = allClaims.flatMap((c) => c.hints?.tags ?? []);
    prepared.push({
      type,
      value,
      enrichment,
      allClaims,
      activityClass: activityClassForPromotion(
        type,
        value,
        enrichment,
        mitre.activityClass,
        hintTags
      ),
      techniqueIds: mitre.techniqueIds,
    });
  }

  const neededKinds = new Set<IntegrationKind>();
  for (const item of prepared) {
    for (const source of item.enrichment.sources) neededKinds.add(source.kind);
  }

  const remappedSourceId = new Map<string, string>();
  await withTenantContext(tenantId, async () => {
    const db = getDb();
    for (const kind of neededKinds) {
      const catalogId = sourceIdForKind(kind);
      const fromSeed = seedSources.find((s) => s.id === catalogId);
      const catalog: Source = fromSeed ?? {
        id: catalogId,
        name: kind,
        category: "vendor",
        reliability: 0.7,
        independentDimension: "community_reports",
        agreementWith: {},
        description: `Promoted from Lookup shared cache / corpus (${kind}).`,
      };
      const namespaced = namespaceSource(tenantId, catalog);
      remappedSourceId.set(catalogId, namespaced.id);
      await db.source.deleteMany({ where: { id: namespaced.id, tenantId } });
      await db.source.create({ data: sourceCreateData(tenantId, namespaced) });
    }
  });

  let created = 0;
  let updated = 0;
  let evidenceRows = 0;

  for (const item of prepared) {
    const indicatorId = stableIndicatorId(tenantId, item.type, item.value);
    await withTenantContext(tenantId, async () => {
      const db = getDb();
      let indicator: Indicator = {
        id: indicatorId,
        type: item.type,
        value: item.value,
        state: "published",
        createdAt: new Date().toISOString(),
        submittedBy: actorId,
        sensitivity: "TLP:AMBER",
        activityClass: item.activityClass,
        description: `Promoted from Lookup shared VendorEnrichmentCache (${item.enrichment.sources
          .map((s) => s.kind)
          .join(", ")}).`,
        tags: ["from-vendor-cache", "lookup-promoted"],
        threatGroupIds: [],
        campaignIds: [],
        internalObservation: false,
        isMassScanner: false,
        mitreTechniques: item.techniqueIds,
      };
      indicator = mergeEnrichmentHints(indicator, item.allClaims);
      indicator = { ...indicator, activityClass: item.activityClass };

      const existing = await db.indicator.findFirst({
        where: { tenantId, id: indicatorId },
      });
      if (existing) {
        await db.indicator.update({
          where: { id: indicatorId },
          data: indicatorUpdateData(indicator),
        });
        await db.$executeRaw`SELECT set_config('app.allow_evidence_purge', 'on', true)`;
        await db.evidence.deleteMany({ where: { tenantId, subjectId: indicatorId } });
        updated += 1;
      } else {
        await db.indicator.create({ data: indicatorCreateData(tenantId, indicator) });
        created += 1;
      }

      const evidence = claimsToEvidence(
        item.allClaims,
        indicatorId,
        (claim) => kindFromClaimExternalId(claim.externalId)!
      ).map((row) => ({
        ...row,
        id: tenantEvidenceId(tenantId, row.id),
        sourceId: remappedSourceId.get(row.sourceId) ?? row.sourceId,
      }));

      if (evidence.length > 0) {
        await db.evidence.createMany({
          data: evidence.map((e) => evidenceCreateData(tenantId, e)),
          skipDuplicates: true,
        });
        evidenceRows += evidence.length;
      }

      console.log(
        `  ${existing ? "~" : "+"} ${item.type} ${item.value} → ${indicatorId} ` +
          `activity=${item.activityClass} evidence=${evidence.length} ` +
          `kinds=${item.enrichment.sources.map((s) => s.kind).join(",")}`
      );
    });
  }

  await withTenantContext(tenantId, async () => {
    const db = getDb();
    console.log("");
    console.log({
      created,
      updated,
      evidenceRows,
      counts: {
        indicators: await db.indicator.count({ where: { tenantId } }),
        evidence: await db.evidence.count({ where: { tenantId } }),
      },
    });
  });
}

main()
  .catch((error) => {
    console.error("seed failed:", error instanceof Error ? error.message : error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
