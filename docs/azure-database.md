# Azure data storage

Production persistence uses **[Azure Database for PostgreSQL — Flexible Server](https://learn.microsoft.com/en-us/azure/postgresql/flexible-server/overview)**. Prisma is the migration/client layer only — the same `prisma/schema.prisma` applies locally (Docker) and on Azure.

## What lives in Azure Postgres

| Table | Purpose |
|-------|---------|
| `TenantAsset` | Organizational asset inventory (CMDB / cloud ingest) |
| `Workspace` | Partner / business-unit workspaces within a tenant |
| `WorkspaceObservation` | Per-workspace indicator encounter telemetry (SIEM/EDR) |
| `Campaign` | Campaign timeline records |
| `Vulnerability` | Tenant-tracked CVE records |
| `IndicatorCveLink` | Explicit indicator ↔ CVE links |
| `UserLegalAcceptance`, `TenantLegalAcceptance` | Legal consent audit trail |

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

Apply schema in CI/CD or on a fresh database:

```bash
npm run db:provision:azure
```

This runs `prisma migrate deploy`, seeds multi-tenant production data (Acme demo + Globex empty + platform internal), and prints a verification summary.

Or step by step:

If the database already has the schema (e.g. after an earlier `db push`), mark the squashed migrations as applied without re-running DDL:

```bash
npm run db:baseline-existing
npm run db:migrate:deploy   # should report no pending migrations
```

Seed a production-shaped empty tenant (users + source catalog only):

```bash
npm run db:seed:empty
```

Seed the full demo walkthrough dataset:

```bash
npm run db:seed:demo
```

Do **not** run `db push` against production.

## Vendor enrichment library (shared external API intelligence)

With `DATABASE_URL` set, vendor pulls are stored in a **platform-wide public library** (`VendorEnrichmentCache`). This layer holds only normalized claims from external APIs (VirusTotal, GreyNoise, AbuseIPDB, etc.) — never tenant analyst submissions, cases, or internal telemetry.

Any tenant or personal instance connected to the same `DATABASE_URL` can read library entries without calling vendor APIs again until TTL expires.

1. **First lookup** (any tenant) → calls vendor API → writes to the shared library
2. **Later lookups** (any tenant) → served from the library until TTL expires

| Variable | Default | Meaning |
|----------|---------|---------|
| `VENDOR_ENRICHMENT_CACHE` | on when `DATABASE_URL` set | Set `0` to disable the library |
| `VENDOR_ENRICHMENT_CACHE_BYPASS` | off | Set `1` to force a live API call |
| `VENDOR_CACHE_TTL_HOURS` | 168 | Library retention when claims returned |
| `VENDOR_CACHE_EMPTY_TTL_HOURS` | 6 | Library retention for empty vendor responses |

Optional full UI persistence (indicators, evidence, etc.) — auto-enabled when `DATABASE_URL` is set; see [phase-b.md](./phase-b.md).

## Inspect library rows

```bash
npm run db:studio
```

Open `VendorEnrichmentCache` to see stored claims per indicator and vendor.
