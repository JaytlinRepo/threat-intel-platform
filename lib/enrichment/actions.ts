"use server";

import { enrichIndicator, applicableEnrichmentKinds } from "@/lib/enrichment/orchestrator";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import { defaultTenantId } from "@/lib/persistence/config";
import {
  isServerConfiguredForKind,
  resolveServerCredentialsForKind,
} from "@/lib/server/tenant-credentials";
import { can } from "@/lib/rbac";
import { getCatalogEntry } from "@/lib/integration-catalog";
import type { IndicatorType, IntegrationKind, Role } from "@/lib/types";

export type EnrichmentSourceStatus = {
  kind: IntegrationKind;
  displayName: string;
  configured: boolean;
};

function assertEnrichmentPermission(role: Role): void {
  if (!can(role, "evidence.add") && !can(role, "indicator.submit")) {
    throw new Error("Permission denied");
  }
}

/** Server-side enrichment — credentials resolved on the server, never in the browser. */
export async function enrichIndicatorAction(input: {
  role: Role;
  indicatorType: IndicatorType;
  indicatorValue: string;
}): Promise<EnrichmentResult> {
  assertEnrichmentPermission(input.role);
  const tenantId = defaultTenantId();
  const kinds = applicableEnrichmentKinds(input.indicatorType);
  const credsByKind = new Map<IntegrationKind, Record<string, string>>();
  await Promise.all(
    kinds.map(async (kind) => {
      credsByKind.set(kind, await resolveServerCredentialsForKind(tenantId, kind, []));
    })
  );

  return enrichIndicator({
    tenantId,
    indicatorType: input.indicatorType,
    indicatorValue: input.indicatorValue,
    resolveCredentials: (kind) => credsByKind.get(kind) ?? {},
  });
}

export async function getEnrichmentSourceStatusAction(input: {
  role: Role;
  indicatorType: IndicatorType;
}): Promise<EnrichmentSourceStatus[]> {
  assertEnrichmentPermission(input.role);
  const tenantId = defaultTenantId();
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
