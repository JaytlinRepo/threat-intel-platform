# Azure data storage

Production persistence uses **[Azure Database for PostgreSQL — Flexible Server](https://learn.microsoft.com/en-us/azure/postgresql/flexible-server/overview)**. Prisma is the migration/client layer only — the same `prisma/schema.prisma` applies locally (Docker) and on Azure.

## What lives in Azure Postgres

| Table | Purpose |
|-------|---------|
| `Tenant`, `User`, `Indicator`, `Evidence`, `Case`, `Integration` | Core platform data (Phase B) |
| `PlatformEvent`, `AuditEntry` | Activity and audit trail |
| `VendorEnrichmentCache` | **Platform-wide** cached VirusTotal / GreyNoise pulls (shared across tenants) |

Integration API keys stay in **Azure Key Vault** (not Postgres columns in v1).

## Local dev (matches Azure schema)

```bash
docker compose up -d
```

Add to `.env.local`:

```bash
DATABASE_URL=postgresql://postgres:dev@localhost:5432/threat_intel
```

Apply schema:

```bash
npm run db:generate
npm run db:push
```

## Azure Flexible Server connection

After provisioning Postgres in your Azure subscription:

```bash
DATABASE_URL="postgresql://USER:PASSWORD@HOST.postgres.database.azure.com:5432/threat_intel?sslmode=require"
```

Deploy schema in CI/CD:

```bash
npx prisma migrate deploy
```

Do **not** run `db push` against production.

## Vendor enrichment cache (no repeat API calls)

With `DATABASE_URL` set, enrichment and integration sync cache vendor pulls **platform-wide** — not per tenant. If Tenant A on one app instance refreshes `8.8.8.8` from VirusTotal, Tenant B (or the same tenant later) serves that result from Postgres until TTL expires.

1. **First lookup** (any tenant) → calls VirusTotal / GreyNoise → stores normalized claims in `VendorEnrichmentCache`
2. **Later lookups** (any tenant or instance sharing `DATABASE_URL`) → served from Postgres until TTL expires (no UI indication).

| Variable | Default | Meaning |
|----------|---------|---------|
| `VENDOR_ENRICHMENT_CACHE` | on when `DATABASE_URL` set | Set `0` to disable |
| `VENDOR_ENRICHMENT_CACHE_BYPASS` | off | Set `1` to force a live API call |
| `VENDOR_CACHE_TTL_HOURS` | 168 | Cache duration when claims returned |
| `VENDOR_CACHE_EMPTY_TTL_HOURS` | 6 | Cache duration for empty vendor responses |

Optional full UI persistence (indicators, evidence, etc.) — auto-enabled when `DATABASE_URL` is set; see [phase-b.md](./phase-b.md).

## Inspect cache rows

```bash
npm run db:studio
```

Open `VendorEnrichmentCache` to see stored claims per indicator and vendor.
