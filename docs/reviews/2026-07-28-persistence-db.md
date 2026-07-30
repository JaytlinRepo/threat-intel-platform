# Routine review — persistence / db / jobs / prisma (2026-07-28)

Focus area (Tuesday): `lib/persistence`, `lib/db`, `lib/jobs`, `prisma/`,
`lib/outcome-ledger` (the last does not exist in the tree).

No code was changed. The one finding below is a tenant-isolation defect whose
fix is a primary-key / schema migration plus a data decision, which is out of
scope for an unambiguous local fix — it is listed here for a maintainer to
schedule.

Verification on the `dev` base: `npm run typecheck` clean, `npm test` green
(2625 passed, 4 skipped).

---

## HIGH — cross-tenant `TenantAsset` primary-key collision breaks connector syncs

**Where:** `lib/persistence/repositories/tenant-assets.ts` (`upsertTenantAssetsFromPull`),
`lib/connectors/apply-tenant-assets.ts` (`stableAssetId`), `prisma/schema.prisma`
(`model TenantAsset`).

**The defect.** A tenant asset's primary key is derived only from the vendor
external id, with no tenant component:

```ts
// lib/connectors/apply-tenant-assets.ts
function stableAssetId(externalId: string): string {
  const slug = externalId.replace(/[^a-z0-9]+/gi, "_").slice(0, 48);
  return `asset_${slug}`;               // e.g. externalId "web-01" -> "asset_web_01"
}
```

`TenantAsset.id` is a **globally unique** primary key (`id String @id`); the
`@@unique([tenantId, id])` alongside it is redundant, not the PK. So two
different tenants that ingest an asset with the same `externalId` map to the
**same physical row**. The upsert writes by that global id:

```ts
await getDb().tenantAsset.upsert({ where: { id }, create: {...}, update: {...} });
```

**Concrete failure path (shared multi-tenant Postgres — the deployment RLS exists for):**

1. Tenant A runs a `servicenow_cmdb` sync and creates `asset_web_01` (`tenantId = A`).
2. Tenant B runs its sync inside `withTenantContext(B)`. Under `TenantAsset`'s
   strict, FORCE'd RLS policy (`tenantId = current_setting('app.tenant_id')`),
   tenant A's row is invisible, so the up-front existence check
   (`findMany({ where: { id: { in: ids } } })`) returns nothing and B's upsert
   proceeds as an insert.
3. Prisma emits `INSERT … ON CONFLICT ("id") DO UPDATE`. The row `asset_web_01`
   already exists physically (owned by A), so the insert violates the global
   primary key. The `ON CONFLICT DO UPDATE` target row is not visible/writable
   under tenant B's RLS, so Postgres raises an error rather than silently
   updating.
4. The error propagates out of `ingestTenantAssetsPersistenceAction` →
   `runIntegrationSyncJob`, where `run-scheduled-connector-syncs.ts` counts the
   whole sync as a **failure**. Tenant B can never ingest that asset, and the
   failure is caused entirely by another tenant's pre-existing data
   (cross-tenant interference / availability failure).

**Why this is not hypothetical — it is deterministic in the fixture/demo path.**
Without ServiceNow credentials the adapter returns `fixtureResult()`
(`lib/connectors/servicenow-cmdb.ts:60-61`), which maps the shared module-scope
constant `seedTenantAssets` to `externalId: snow_fixture_${a.id}`
(`servicenow-cmdb.ts:174-175`). Every tenant therefore produces the **identical**
set of asset ids (`asset_snow_fixture_*`). `servicenow_cmdb` is in
`SCHEDULED_CONNECTOR_KINDS` (`lib/jobs/schedule.ts`), and the scheduled-sync job
iterates every tenant in the one database — so the second tenant to sync in
fixture mode collides every time.

**Refutation attempted:**
- *"By-primary-key writes are safe under RLS."* True for plain `update`/`delete`
  (they match zero rows harmlessly). It is **not** true for `upsert`: `INSERT …
  ON CONFLICT` enforces the unique/PK constraint physically, before RLS
  visibility, so it collides rather than no-ops.
- *"Dedicated DB per tenant (commitment §5) means no collision."* In a
  dedicated-subscription deployment, yes. But the code clearly targets shared
  co-tenancy: FORCE'd RLS policies, and `run-scheduled-connector-syncs`
  enumerating all tenants from a single Prisma client then switching RLS context
  per tenant. The bug bites exactly that deployment mode.
- Nothing in `docs/decisions.md` records a tenant-agnostic asset id as intentional.

**Worst case if RLS were ever misconfigured/removed on this table:** the
`update` branch (which also omits `tenantId`) would overwrite tenant A's
`name/kind/exposure/criticality/businessService/matchKeys` while leaving
`tenantId = A` — silent cross-tenant data corruption. RLS currently converts
that into a hard error, but the missing tenant scoping is the root defect either
way.

**Why not fixed here.** The real fix changes the key shape — either make the id
tenant-scoped (`asset_<tenantId>_<slug>`) or make the primary key composite
(`@@id([tenantId, id])`) and update every `where: { id }` lookup. Both require a
Prisma migration and a decision about existing rows and the id format that flows
into the in-memory store (`applyTenantAssets`) — a schema/data-model change, not
an unambiguous local edit. Listing for a maintainer.

**Fix direction (for the follow-up):** prefer a composite primary key
`@@id([tenantId, id])`, drop the now-redundant `@@unique([tenantId, id])`, switch
the upsert/pre-check to the `tenantId_id` compound where, and keep `stableAssetId`
as-is so the in-memory id format is unchanged. A backfill is only needed if two
tenants already share an asset id.

---

## Also reviewed — no finding

- `lib/db/{client,tenant-context,transaction-context}.ts` — RLS context wiring
  is sound; `getDb()` correctly returns the active tx client so `app.tenant_id`
  applies to every scoped query.
- `lib/persistence/repositories/vendor-cache.ts`, `ide-brief-cache.ts` — the bare
  `prisma` client here is the documented, intentional cross-tenant shared cache.
- All other repositories (`indicators`, `ingest`, `cases`, `dispositions`,
  `integrations`, `integration-push`, `threat-groups`, `users`, `watchlists`,
  `webhooks`, `service-principals`, `saved-searches`,
  `intelligence-requirements`, `audit-events`, `legal-acceptance`,
  `personal-api-keys`, `tenant`) — writes stamp `tenantId`, mutations do a
  tenant-scoped `findFirst` before by-PK updates, list/get endpoints paginate and
  scope by `tenantId`.
- `lib/jobs/*` — external vendor HTTP runs outside the interactive DB
  transaction; cron enumeration of all tenants uses the `Tenant`
  `tenant_registry_select USING (true)` policy legitimately.
