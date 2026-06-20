# Tenant isolation and blast-radius control

ThreatGrid supports two deployment shapes on Postgres:

| Mode | Env | Postgres | Who shares what |
|------|-----|----------|-----------------|
| **Shared** (default) | `TENANT_ISOLATION_MODE=shared` | One `DATABASE_URL`, many `tenantId` rows | All customers on the same server; isolated by app filters + RLS |
| **Dedicated** | `TENANT_ISOLATION_MODE=dedicated` | One `DATABASE_URL` **per customer** (separate Worker deploy) | Only `PERSISTENCE_TENANT_ID` is served; other tenants rejected at the app layer |

## Row-level security (RLS)

Migrations apply Postgres RLS on all tenant-scoped tables:

1. `20260618000001_rls` — permissive policies (NULL `app.tenant_id` sees all rows; useful for local dev before strict migration).
2. `20260627000001_rls_strict` — **production shape**: no NULL bypass, `FORCE ROW LEVEL SECURITY` on table owner.

Application code sets session variables inside transactions:

| Variable | Set by | Purpose |
|----------|--------|---------|
| `app.tenant_id` | `withTenantContext()` | All reads/writes for tenant data |
| `app.auth_user_id` | `withAuthLookupContext()` | Resolve a user's tenant before login context exists |

Apply strict RLS on Azure after deploy:

```bash
DATABASE_URL="..." npm run db:migrate:deploy
```

Enable in the Worker (strict RLS is automatic when dedicated):

```bash
STRICT_TENANT_RLS=1
```

## Per-tenant rate limits

In-process sliding window (per Worker isolate) caps persistence traffic:

| Variable | Default | Scope |
|----------|---------|-------|
| `TENANT_RATE_LIMIT_PER_MINUTE` | 300 | Separate buckets for hydration (`read`) and mutations (`write`) |

Returns HTTP 429 from `/api/persistence/tenant` when exceeded.

For heavier production load, front Postgres with **PgBouncer** or **Prisma Accelerate** and set Azure connection limits per database user.

## Dedicated Postgres per enterprise customer

Large customers get their own blast radius: separate Azure Flexible Server, separate Cloudflare Worker, and dedicated env:

```bash
# Worker secrets / .dev.vars
TENANT_ISOLATION_MODE=dedicated
PERSISTENCE_TENANT_ID=tenant_contoso_prod
PERSISTENCE_TENANT_NAME=Contoso
STRICT_TENANT_RLS=1          # optional — auto-on in dedicated mode
DATABASE_URL=postgresql://...@contoso-pg.postgres.database.azure.com:5432/threat_intel?sslmode=require
AUTH_SECRET=...
DEMO_LOGIN_ENABLED=0
```

Provisioning checklist:

1. Create Azure Postgres (or use `scripts/provision-dedicated-tenant-db.sh`).
2. `npm run db:migrate:deploy` against the new URL.
3. `npm run db:seed:empty` (or customer-specific seed).
4. Deploy Worker with customer-specific `wrangler.toml` / secrets — **do not reuse the demo `DATABASE_URL`**.

The shared demo at `threatgrid.app-demo.workers.dev` stays in **shared** mode with Acme + Globex tenants for walkthroughs.

## What stays shared even in multi-tenant mode

`VendorEnrichmentCache` is platform-wide (public vendor API pulls). Tenant intel (indicators, cases, secrets, integrations) never crosses `tenantId`.

See also [azure-database.md](./azure-database.md) and [cloudflare-deploy.md](./cloudflare-deploy.md).
