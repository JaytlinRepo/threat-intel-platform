# Phase B — Production-readiness

**Started:** 2026-06-16  
**Goal:** Replace the in-memory Zustand prototype with a sellable v1.0 — real persistence, auth, selective live integrations, and an API surface.

The adapter contract (`lib/connectors/`), enrichment pipeline (`lib/enrichment/`), and event model (`lib/events.ts`) are locked. Phase B is wiring, not redesign.

## Production persistence target

**Database:** [Azure Database for PostgreSQL — Flexible Server](https://learn.microsoft.com/en-us/azure/postgresql/flexible-server/overview)  
**ORM / migrations:** Prisma (`prisma/schema.prisma`) — tooling only; not a hosted data plane  
**Secrets:** Azure Key Vault (integration credentials, `DATABASE_URL` via managed identity in prod)  
**App runtime:** Next.js on Azure App Service or equivalent; connector scheduler via Inngest

Prisma is **not** the database. It generates a typed client and runs migrations against whatever Postgres instance `DATABASE_URL` points at. Local Docker Postgres and Azure Flexible Server use the **same schema** — only the connection string changes.

### Why Postgres on Azure (not a separate “cloud DB” category)

The product model is relational and audit-heavy: indicators, append-only evidence, cases, platform events, immutable audit. That needs transactions, foreign keys, and unique constraints (`tenantId + type + value`, `ev_ext_*` idempotency). Managed Postgres on Azure matches the per-tenant isolation story (dedicated subscription, CMK, private endpoints) already told in the UI.

Scale comes from **managed infrastructure + connection pooling**, not from swapping to document/键-value stores.

```
┌─────────────────────────────────────────────────────────────┐
│  Next.js (App Service / container)                          │
│    lib/persistence/*  →  Prisma Client  →  lib/db/client.ts │
└──────────────────────────────┬──────────────────────────────┘
                               │ DATABASE_URL (TLS, private link)
                               ▼
┌─────────────────────────────────────────────────────────────┐
│  Azure Database for PostgreSQL — Flexible Server            │
│    · tenantId on every row + RLS policies                   │
│    · customer-managed key (CMK) per enterprise tenant       │
│    · optional read replica for reporting later              │
└─────────────────────────────────────────────────────────────┘

Integration secrets  →  Azure Key Vault  (not Postgres columns in v1)
Connector schedule   →  Inngest
Audit mirror         →  Azure Log Analytics (existing settings UI)
```

### Dev vs production

| | **Local / CI** | **Production** |
|---|---|---|
| Postgres | Docker (`postgres:16`) or Neon free tier for personal dev | Azure Database for PostgreSQL Flexible Server |
| Schema apply | `npm run db:push` (fast iteration) | `npm run db:migrate` in CI/CD — versioned migrations only |
| `DATABASE_URL` | `postgresql://postgres:dev@localhost:5432/threat_intel` | Azure connection string; SSL required; prefer private endpoint |
| Pooling | Direct connection OK | PgBouncer or [Prisma Accelerate](https://www.prisma.io/data-platform/accelerate) if serverless/edge needs it |
| UI data | Zustand seed (default until repos land) | Server-fetched per tenant from Postgres |

**Never run `db push` against production.** Migrations are the contract.

## Sequencing

| # | Workstream | Size | Status |
|---|------------|------|--------|
| 1 | **Postgres + Prisma** — schema, migrations, `tenantId` on every row | L | 🟢 Schema + migrations landed |
| 2 | **Repository layer** — `lib/persistence/` mirrors store mutations | L | 🟢 Core entities + vendor cache wired |
| 3 | **Entra ID SSO + SCIM** — replace mock login | L | ❌ Not started |
| 4 | **Azure Key Vault** — integration secrets; remove localStorage creds | M | ❌ Not started |
| 5 | **Connector runtime** — Inngest scheduler, webhook receivers | M | ❌ Not started |
| 6 | **Read-only REST + GraphQL** | M | ❌ Not started |
| 7 | **Two live integrations** — pick from catalog per design partner | M each | ❌ Not started |
| 8 | **Immutable audit backend** — append-only + Log Analytics mirror | M | ❌ Not started |

## Persistence migration plan

See also [wiring-matrix.md](./wiring-matrix.md) for tier × table × persistence status.

Core tables in `prisma/schema.prisma`:

- `Tenant` — isolation boundary
- `User`, `Indicator`, `Evidence`, `Case`, `Integration`
- `PlatformEvent`, `AuditEntry`
- `VendorEnrichmentCache` — cached VirusTotal / GreyNoise pull results (TTL) to avoid repeat API calls during dev and testing

JSON columns hold nested shapes (chain of custody, case notes) until normalized in a follow-up migration.

### Vendor enrichment cache

When `DATABASE_URL` is set, **Refresh from sources**, submit-time enrichment, and integration sync use a two-tier vendor cache before calling live APIs:

1. **In-process staging** — live pulls are staged in memory for the current app instance (default `VENDOR_ENRICHMENT_CACHE_WRITE_MODE=weekly`).
2. **Postgres `VendorEnrichmentCache`** — shared across all tenants; read on cache miss; bulk-flushed weekly via the `vendor-cache-flush` cron job (`0 3 * * 0`).

| Env | Purpose |
|-----|---------|
| `DATABASE_URL` | Required — Azure Postgres or local Docker |
| `VENDOR_ENRICHMENT_CACHE=0` | Disable cache (always call vendors) |
| `VENDOR_ENRICHMENT_CACHE_WRITE_MODE` | `weekly` (default) or `immediate` (legacy per-pull upsert) |
| `VENDOR_ENRICHMENT_CACHE_BYPASS=1` | One-off live pull; still stages/writes cache after |
| `VENDOR_CACHE_TTL_HOURS` | Success TTL (default 168h) |
| `VENDOR_CACHE_EMPTY_TTL_HOURS` | Empty-result TTL (default 6h) |

Cache is independent of `USE_PERSISTENCE` — you can cache vendor pulls without full UI hydration.

### Row-level isolation

Every tenant-scoped table carries `tenantId`. Application queries always filter by tenant from the session. Production adds **Postgres RLS** policies as a second line of defense (defense in depth per §2.5 isolation commitment).

### Cutover strategy

1. **Repository layer** — `lib/persistence/indicators.ts`, etc. mirror `lib/store.ts` mutations.
2. **Dual-write (optional)** — mutations write Zustand + Postgres during transition.
3. **Feature flag** — `DATABASE_URL` enables persistence automatically; set `USE_PERSISTENCE=0` to disable.
4. **Seed command** — `prisma db seed` loads demo tenant from `lib/seed.ts` shapes.
5. **Remove client seed** — session loads from server components / API per tenant.

### Local development

```bash
# Dev-only — do not use in production
docker compose up -d
# or: docker run --name tip-db -e POSTGRES_PASSWORD=dev -e POSTGRES_DB=threat_intel \
#   -p 5432:5432 -d postgres:16

# .env.local
DATABASE_URL="postgresql://postgres:dev@localhost:5432/threat_intel"

npm run db:generate
npm run db:push
```

### Production deploy (Azure)

1. Provision **Azure Database for PostgreSQL Flexible Server** in the customer’s subscription (or your hosted subscription for multi-tenant v1 with RLS).
2. Enable TLS, private endpoint, and CMK if the contract requires it.
3. Set `DATABASE_URL` in App Service configuration (or Key Vault reference).
4. Run `npx prisma migrate deploy` in the release pipeline.
5. Enable connection pooling if the app tier scales horizontally.

Example connection string shape (app uses Prisma’s URL as-is):

```
postgresql://USER:PASSWORD@HOST.postgres.database.azure.com:5432/threat_intel?sslmode=require
```

Until `DATABASE_URL` is set, the app **ignores** the database and behaves as today.

### Enable persistence locally

```bash
# .env.local — only DATABASE_URL is required; persistence auto-enables
DATABASE_URL="postgresql://postgres:dev@localhost:5432/threat_intel"

npm run db:up          # or: docker compose up -d
npm run db:push
npm run dev:fast
```

On load, `PersistenceHydrator` fetches `/api/persistence/tenant` and hydrates indicators, evidence, cases, integrations, users, events, and audit in Zustand. An empty database is auto-seeded with the empty tenant bundle (users + catalog sources, no demo IOCs).

Mutations dual-write to Postgres: submit, promote, enrich, update indicator (description/tags), cases, integrations, connector ingest, audit append, platform events, and profile updates. Vendor enrichment cache (VirusTotal / GreyNoise) writes independently when `DATABASE_URL` is set.

To disable: `USE_PERSISTENCE=0` (server) and/or `NEXT_PUBLIC_USE_PERSISTENCE=0` (client sync/hydration).

## What stays in the prototype layer

- Marketing landing + mock login (until Entra ships)
- Deterministic coach (`lib/coach.ts`)
- Seeded demo via `NEXT_PUBLIC_DEMO_DATA`

## References

- Roadmap: `docs/roadmap.md` § Phase B
- Connector contract: `docs/decisions.md` §12
- Enrichment: `docs/decisions.md` §13
- Azure PostgreSQL: <https://learn.microsoft.com/en-us/azure/postgresql/flexible-server/>
