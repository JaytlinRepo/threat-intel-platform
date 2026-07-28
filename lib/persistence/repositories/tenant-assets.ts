import { getDb } from "@/lib/db/transaction-context";
import { assetIdForExternalId } from "@/lib/connectors/apply-tenant-assets";
import type { NormalizedTenantAsset } from "@/lib/connectors/types";
import { tenantAssetUpsertData, toTenantAsset } from "@/lib/persistence/mappers";
import type { TenantContext } from "@/lib/persistence/types";
import type { TenantAsset } from "@/lib/types";

export async function listTenantAssets(tenantId: string): Promise<TenantAsset[]> {
  const rows = await getDb().tenantAsset.findMany({
    where: { tenantId },
    orderBy: { name: "asc" },
  });
  return rows.map(toTenantAsset);
}

export async function upsertTenantAssetsFromPull(
  ctx: TenantContext,
  input: {
    incoming: NormalizedTenantAsset[];
    externalSource: string;
  }
): Promise<{ created: number; updated: number }> {
  // One batched existence check up front, instead of a `findUnique` right
  // before every `upsert` (which doubled the query count for no reason —
  // `upsert` alone is enough to write the row; we only needed to know
  // which ids were already present to report created vs updated).
  const ids = input.incoming.map((row) => assetIdForExternalId(row.externalId));
  const existingRows = await getDb().tenantAsset.findMany({
    where: { tenantId: ctx.tenantId, id: { in: ids } },
    select: { id: true },
  });
  const existingIds = new Set(existingRows.map((row) => row.id));

  let created = 0;
  let updated = 0;

  for (const row of input.incoming) {
    const id = assetIdForExternalId(row.externalId);
    const asset: TenantAsset = {
      id,
      name: row.name,
      kind: row.kind,
      exposure: row.exposure,
      criticality: row.criticality,
      businessService: row.businessService,
      matchKeys: row.matchKeys,
    };

    await getDb().tenantAsset.upsert({
      where: {
        tenantId_id: {
          tenantId: ctx.tenantId,
          id,
        },
      },
      create: tenantAssetUpsertData(ctx.tenantId, asset, {
        externalSource: input.externalSource,
        externalId: row.externalId,
      }),
      update: {
        name: asset.name,
        kind: asset.kind,
        exposure: asset.exposure,
        criticality: asset.criticality,
        businessService: asset.businessService,
        matchKeys: asset.matchKeys,
        externalSource: input.externalSource,
        externalId: row.externalId,
      },
    });

    if (existingIds.has(id)) updated += 1;
    else created += 1;
  }

  return { created, updated };
}
