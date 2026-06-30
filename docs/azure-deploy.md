# Azure deploy — API tier + Postgres

Production persistence runs on **Azure Database for PostgreSQL — Flexible Server** with Prisma on an **Azure Container Apps** (or App Service) API tier. The Cloudflare Worker hosts the edge UI and proxies persistence/cron to Azure when `PERSISTENCE_API_URL` is set — Prisma never ships in the Worker bundle.

## Architecture

```
┌─────────────────────────────┐     HTTPS      ┌──────────────────────────────────┐
│ Cloudflare Worker (edge UI) │ ─────────────► │ Azure Container Apps (API tier)  │
│  CLOUDFLARE_WORKER_BUILD=1  │  PERSISTENCE │  DATABASE_URL → Azure Postgres   │
│  no Prisma in bundle        │  _API_URL    │  Prisma + lib/persistence/*      │
└─────────────────────────────┘                └──────────────────────────────────┘
```

For a single-region deployment without Cloudflare, run only the Azure API tier and point users at its URL.

## 1. Provision Azure Postgres

```bash
./scripts/provision-dedicated-tenant-db.sh platform eastus2
```

Or use an existing Flexible Server — see [azure-database.md](./azure-database.md).

Apply migrations:

```bash
DATABASE_URL="postgresql://USER:PASS@HOST.postgres.database.azure.com:5432/threat_intel?sslmode=require" \
  npm run db:migrate:deploy

DATABASE_URL="..." npm run db:seed:empty   # or db:seed:demo
```

## 2. Build and deploy the API tier

```bash
# Local smoke test
npm run azure:docker:build
npm run azure:docker:run   # needs .env.local with DATABASE_URL, AUTH_SECRET, etc.

# Azure Container Apps (requires `az login`)
./scripts/azure-app-deploy.sh
```

The script:

1. Builds the Docker image (`DOCKER_BUILD=1` → Next.js standalone)
2. Pushes to Azure Container Registry
3. Deploys Container App with `DATABASE_URL` and other secrets from `.env.local`

Set on the Azure app:

| Variable | Purpose |
|----------|---------|
| `DATABASE_URL` | Azure Postgres connection string (`sslmode=require`) |
| `AUTH_SECRET` | NextAuth session signing |
| `PERSISTENCE_API_SECRET` | Shared secret for Worker → API proxy |
| `ENTRA_*` | Enterprise SSO (optional) |
| `SECRETS_ENCRYPTION_KEY` | Encrypted connector credentials in Postgres |
| `NEXTAUTH_URL` | Public URL of the Azure app |

## 3. Wire Cloudflare Worker to Azure

After the API tier is live, set Worker secrets:

```bash
npx wrangler secret put PERSISTENCE_API_URL
# e.g. https://threatgrid-api.eastus2.azurecontainerapps.io

npx wrangler secret put PERSISTENCE_API_SECRET
# same value as on the Azure app

npx wrangler secret put CRON_SECRET
```

Deploy the slim Worker:

```bash
npm run cf:deploy
```

The Worker build sets `CLOUDFLARE_WORKER_BUILD=1`, which stubs Prisma/pg and proxies:

- `GET /api/persistence/tenant` → Azure API
- Cron `connector-sync` → `POST {PERSISTENCE_API_URL}/api/cron/connector-sync`

## 4. Environment reference

```bash
# Azure API tier (.env.local / Container App secrets)
DATABASE_URL=postgresql://...@....postgres.database.azure.com:5432/threat_intel?sslmode=require
NEXTAUTH_URL=https://threatgrid-api.eastus2.azurecontainerapps.io
PERSISTENCE_API_SECRET=<random>

# Cloudflare Worker (wrangler secrets)
PERSISTENCE_API_URL=https://threatgrid-api.eastus2.azurecontainerapps.io
PERSISTENCE_API_SECRET=<same as Azure>
CRON_SECRET=<random>
```

## Local development

Local `npm run dev` uses Docker Postgres directly — no split tier:

```bash
docker compose up -d
DATABASE_URL=postgresql://postgres:dev@localhost:5432/threat_intel npm run dev:fast
```
