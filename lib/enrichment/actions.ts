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
import { withTenantContext } from "@/lib/db/tenant-context";
import { tenantMetaForId } from "@/lib/persistence/config";
import { checkTenantRateLimit } from "@/lib/persistence/tenant-rate-limit";
import { ensureTenant } from "@/lib/persistence/repositories/tenant";
import {
  getIndicatorLastManualEnrichmentAt,
  recordManualEnrichmentRefresh,
} from "@/lib/persistence/repositories/indicators";
import { isDatabaseConfigured } from "@/lib/db/config";
import {
  isServerConfiguredForKind,
  resolveServerCredentialsForKind,
} from "@/lib/server/tenant-credentials";
import { canEdit, type UserPermissionSlice } from "@/lib/rbac";
import { getCatalogEntry } from "@/lib/integration-catalog";
import type { IndicatorType, IntegrationKind, Role } from "@/lib/types";
import { normalizeIndicatorValue } from "@/lib/indicator-normalize";
import { userFacingError } from "@/lib/user-facing-errors";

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
    throw new Error(userFacingError("Permission denied", "permission"));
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
  const indicatorType = input.indicatorType;
  const indicatorValue = normalizeIndicatorValue(indicatorType, input.indicatorValue);
  const ctx = await resolvePersistenceContext(input);
  if (isDatabaseConfigured() && !checkTenantRateLimit(ctx.tenantId, "write")) {
    throw new Error(userFacingError("Tenant rate limit exceeded", "enrichment"));
  }

  return withTenantContext(ctx.tenantId, async () => {
    if (isDatabaseConfigured()) {
      await ensureTenant(tenantMetaForId(ctx.tenantId));
    }

    if (mode === "auto" && isDatabaseConfigured()) {
      const library = await readVendorEnrichmentLibrary({
        indicatorType,
        indicatorValue,
        kinds: applicableEnrichmentKinds(indicatorType),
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
        ctx.tenantId,
        input.indicatorId,
        input.lastManualEnrichmentAt
      );
      assertManualRefreshAllowed(lastAt);
    }

    const kinds = applicableEnrichmentKinds(indicatorType);
    const credsByKind = new Map<IntegrationKind, Record<string, string>>();
    await Promise.all(
      kinds.map(async (kind) => {
        credsByKind.set(
          kind,
          await resolveServerCredentialsForKind(ctx.tenantId, kind, [])
        );
      })
    );

    const result = await enrichIndicator({
      tenantId: ctx.tenantId,
      indicatorType,
      indicatorValue,
      resolveCredentials: (kind) => credsByKind.get(kind) ?? {},
      bypassCache: mode === "manual",
      toolPlanMode: mode === "manual" ? "comprehensive" : "standard",
    });

    if (mode === "manual" && input.indicatorId) {
      const at = new Date();
      if (isDatabaseConfigured()) {
        await recordManualEnrichmentRefresh(ctx.tenantId, input.indicatorId, at);
      }
      return { ...result, lastManualEnrichmentAt: at.toISOString() };
    }

    return result;
  });
}

export { EnrichmentRefreshCooldownError };

export async function getEnrichmentSourceStatusAction(input: {
  role: Role;
  actorId: string;
  tenantId?: string;
  indicatorType: IndicatorType;
}): Promise<EnrichmentSourceStatus[]> {
  assertEnrichmentPermission(input);
  const ctx = await resolvePersistenceContext(input);

  return withTenantContext(ctx.tenantId, async () => {
    const kinds = applicableEnrichmentKinds(input.indicatorType);

    return Promise.all(
      kinds.map(async (kind) => {
        const entry = getCatalogEntry(kind);
        return {
          kind,
          displayName: entry?.displayName ?? kind,
          configured: await isServerConfiguredForKind(ctx.tenantId, kind),
        };
      })
    );
  });
}
