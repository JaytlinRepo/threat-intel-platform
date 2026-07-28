-- TenantAsset: global PK on `id` → composite PK (`tenantId`, `id`).
--
-- `stableAssetId` is `asset_<slug(externalId)>` with no tenant component. Under a
-- shared Postgres + FORCE RLS, tenant B's upsert (`INSERT … ON CONFLICT (id)`)
-- collided with tenant A's invisible row and raised instead of inserting B's copy.
-- Existing rows keep their ids; no data rewrite. Same logical id may now exist
-- once per tenant. See docs/decisions.md §47.

ALTER TABLE "TenantAsset" DROP CONSTRAINT "TenantAsset_pkey";

DROP INDEX IF EXISTS "TenantAsset_tenantId_id_key";

DROP INDEX IF EXISTS "TenantAsset_tenantId_idx";

ALTER TABLE "TenantAsset" ADD CONSTRAINT "TenantAsset_pkey" PRIMARY KEY ("tenantId", "id");
