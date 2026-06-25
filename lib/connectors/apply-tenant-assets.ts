// Merge CMDB / asset inventory pulls into tenant asset state.

import type { NormalizedTenantAsset } from "./types";
import type { TenantAsset } from "../types";

function stableAssetId(externalId: string): string {
  const slug = externalId.replace(/[^a-z0-9]+/gi, "_").slice(0, 48);
  return `asset_${slug}`;
}

export function assetIdForExternalId(externalId: string): string {
  return stableAssetId(externalId);
}

export function applyTenantAssets(input: {
  existing: TenantAsset[];
  incoming: NormalizedTenantAsset[];
  externalSource?: string;
}): { assets: TenantAsset[]; created: number; updated: number } {
  const byExternal = new Map<string, TenantAsset>();
  for (const asset of input.existing) {
    const key = (asset as TenantAsset & { externalId?: string }).externalId ?? asset.id;
    byExternal.set(key, asset);
  }

  let created = 0;
  let updated = 0;
  const next = [...input.existing];
  const indexById = new Map(next.map((a, i) => [a.id, i]));

  for (const row of input.incoming) {
    const id = stableAssetId(row.externalId);
    const existingIdx = indexById.get(id);
    const merged: TenantAsset & { externalId?: string; externalSource?: string } = {
      id,
      name: row.name,
      kind: row.kind,
      exposure: row.exposure,
      criticality: row.criticality,
      businessService: row.businessService,
      matchKeys: row.matchKeys,
      externalId: row.externalId,
      externalSource: input.externalSource,
    };

    if (existingIdx !== undefined) {
      const prev = next[existingIdx]!;
      const changed =
        prev.name !== merged.name ||
        prev.kind !== merged.kind ||
        prev.exposure !== merged.exposure ||
        prev.criticality !== merged.criticality ||
        prev.businessService !== merged.businessService ||
        JSON.stringify(prev.matchKeys) !== JSON.stringify(merged.matchKeys);

      if (changed) {
        next[existingIdx] = merged;
        updated += 1;
      }
    } else {
      next.push(merged);
      indexById.set(id, next.length - 1);
      byExternal.set(row.externalId, merged);
      created += 1;
    }
  }

  return { assets: next, created, updated };
}
