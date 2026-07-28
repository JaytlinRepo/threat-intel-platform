// Merge CMDB / asset inventory pulls into tenant asset state.

import type { NormalizedTenantAsset } from "./types";
import type { TenantAsset } from "../types";

type AssetWithExternal = TenantAsset & {
  externalId?: string;
  externalSource?: string;
};

/** Logical id within a tenant — not globally unique (composite PK; decisions §47). */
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
  let created = 0;
  let updated = 0;
  const next: AssetWithExternal[] = input.existing.map((a) => ({ ...a }));
  const indexById = new Map(next.map((a, i) => [a.id, i]));
  const indexByExternal = new Map<string, number>();
  for (let i = 0; i < next.length; i++) {
    const externalId = next[i]!.externalId;
    if (externalId) indexByExternal.set(externalId, i);
  }

  for (const row of input.incoming) {
    const id = stableAssetId(row.externalId);
    const existingIdx =
      indexByExternal.get(row.externalId) ?? indexById.get(id);
    const merged: AssetWithExternal = {
      id: existingIdx !== undefined ? next[existingIdx]!.id : id,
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
        prev.externalId !== merged.externalId ||
        JSON.stringify(prev.matchKeys) !== JSON.stringify(merged.matchKeys);

      if (changed) {
        next[existingIdx] = merged;
        updated += 1;
      }
      indexByExternal.set(row.externalId, existingIdx);
      indexById.set(merged.id, existingIdx);
    } else {
      next.push(merged);
      const idx = next.length - 1;
      indexById.set(merged.id, idx);
      indexByExternal.set(row.externalId, idx);
      created += 1;
    }
  }

  return { assets: next, created, updated };
}
