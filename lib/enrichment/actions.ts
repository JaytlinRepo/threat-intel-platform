"use server";

import { enrichIndicator, applicableEnrichmentKinds } from "@/lib/enrichment/orchestrator";
import {
  readVendorEnrichmentLibrary,
  vendorLibraryHasDisplayableData,
} from "@/lib/enrichment/vendor-library";
import {
  assertManualRefreshAllowed,
  EnrichmentRefreshCooldownError,
} from "@/lib/enrichment/refresh-cooldown";
import { isVendorLibraryEnrichmentStale } from "@/lib/enrichment/enrichment-staleness";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import { resolvePersistenceContext } from "@/lib/auth/resolve-tenant";
import { tenantMetaForId } from "@/lib/persistence/config";
import { ensureTenant } from "@/lib/persistence/repositories/tenant";
import {
  getIndicatorLastManualEnrichmentAt,
  recordManualEnrichmentRefresh,
} from "@/lib/persistence/repositories/indicators";
import { isDatabaseConfigured } from "@/lib/db/client";
import {
  isServerConfiguredForKind,
  resolveServerCredentialsForKind,
} from "@/lib/server/tenant-credentials";
import { canEdit, type UserPermissionSlice } from "@/lib/rbac";
import { getCatalogEntry } from "@/lib/integration-catalog";
import type { IndicatorType, IntegrationKind, Role } from "@/lib/types";

export type EnrichmentSourceStatus = {
  kind: IntegrationKind;
  displayName: string;
  configured: boolean;
};

export type EnrichIndicatorMode = "auto" | "manual";

export type EnrichIndicatorActionResult = EnrichmentResult & {
  lastManualEnrichmentAt?: string;
};

function assertEnrichmentPermission(input: UserPermissionSlice): void {
  if (!canEdit(input)) {
    throw new Error("Permission denied");
  }
}

async function resolveLastManualEnrichmentAt(
  tenantId: string,
  indicatorId: string | undefined,
  clientLastAt: string | undefined
): Promise<string | undefined> {
  if (isDatabaseConfigured() && indicatorId) {
    const row = await getIndicatorLastManualEnrichmentAt(tenantId, indicatorId);
    return row?.toISOString() ?? clientLastAt;
  }
  return clientLastAt;
}

/** Server-side enrichment — credentials resolved on the server, never in the browser. */
export async function enrichIndicatorAction(input: {
  role: Role;
  actorId: string;
  tenantId?: string;
  canRead?: boolean;
  canEdit?: boolean;
  canSubmitIndicators?: boolean;
  indicatorId?: string;
  indicatorType: IndicatorType;
  indicatorValue: string;
  mode?: EnrichIndicatorMode;
  /** Client copy when persistence is off — server still enforces when DB is configured. */
  lastManualEnrichmentAt?: string;
}): Promise<EnrichIndicatorActionResult> {
  assertEnrichmentPermission(input);
  const mode = input.mode ?? "auto";
  const tenantId = (await resolvePersistenceContext(input)).tenantId;
  if (isDatabaseConfigured()) {
    await ensureTenant(tenantMetaForId(tenantId));
  }

  if (mode === "auto" && isDatabaseConfigured()) {
    const library = await readVendorEnrichmentLibrary({
      indicatorType: input.indicatorType,
      indicatorValue: input.indicatorValue,
      kinds: applicableEnrichmentKinds(input.indicatorType),
    });
    if (
      vendorLibraryHasDisplayableData(library) &&
      !isVendorLibraryEnrichmentStale(library)
    ) {
      return library;
    }
  }

  if (mode === "manual") {
    const lastAt = await resolveLastManualEnrichmentAt(
      tenantId,
      input.indicatorId,
      input.lastManualEnrichmentAt
    );
    assertManualRefreshAllowed(lastAt);
  }

  const kinds = applicableEnrichmentKinds(input.indicatorType);
  const credsByKind = new Map<IntegrationKind, Record<string, string>>();
  await Promise.all(
    kinds.map(async (kind) => {
      credsByKind.set(kind, await resolveServerCredentialsForKind(tenantId, kind, []));
    })
  );

  const result = await enrichIndicator({
    tenantId,
    indicatorType: input.indicatorType,
    indicatorValue: input.indicatorValue,
    resolveCredentials: (kind) => credsByKind.get(kind) ?? {},
    bypassCache: mode === "manual",
  });

  if (mode === "manual" && input.indicatorId) {
    const at = new Date();
    if (isDatabaseConfigured()) {
      await recordManualEnrichmentRefresh(tenantId, input.indicatorId, at);
    }
    return { ...result, lastManualEnrichmentAt: at.toISOString() };
  }

  return result;
}

export { EnrichmentRefreshCooldownError };

export async function getEnrichmentSourceStatusAction(input: {
  role: Role;
  actorId: string;
  tenantId?: string;
  indicatorType: IndicatorType;
}): Promise<EnrichmentSourceStatus[]> {
  assertEnrichmentPermission(input);
  const tenantId = (await resolvePersistenceContext(input)).tenantId;
  const kinds = applicableEnrichmentKinds(input.indicatorType);

  const statuses = await Promise.all(
    kinds.map(async (kind) => {
      const entry = getCatalogEntry(kind);
      return {
        kind,
        displayName: entry?.displayName ?? kind,
        configured: await isServerConfiguredForKind(tenantId, kind),
      };
    })
  );
  return statuses;
}
