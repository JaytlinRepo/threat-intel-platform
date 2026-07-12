# Azure deploy — full app on Container Apps

> **Dev vs production:** see [environments.md](./environments.md) for the full two-environment setup, CI/CD, and branch flow.

Production runs the **entire Intellescope app** (UI + API + Prisma) as one
**Azure Container App**, backed by **Azure Database for PostgreSQL — Flexible
Server**. A single Container App is a complete host — no Cloudflare required.
Point `intellescope.io` at it with a managed-certificate custom domain.

```
                    ┌──────────────────────────────────────────┐
   intellescope.io  │ Azure Container App  (intellescope-app)   │
  ───────────────►  │  full Next.js standalone (UI + API)       │
   (managed cert)   │  Prisma → DATABASE_URL                     │
                    └───────────────────┬──────────────────────┘
                                        │ sslmode=require
                            ┌───────────▼───────────┐
                            │ Azure PostgreSQL       │
                            │ Flexible Server        │
                            └────────────────────────┘
```

> Cloudflare is now **optional**. The old split-tier (Cloudflare Worker edge +
> Azure API) still works — set `PERSISTENCE_API_URL` on the Worker to this
> app's URL — but is not needed to go to production.

## Prerequisites

- `az login` (Azure CLI ≥ 2.80)
- An `.env.local` with at least `DATABASE_URL` and `AUTH_SECRET`
- Docker only if you want a local smoke test (Azure builds the image remotely)

## 1. Provision Postgres

```bash
./scripts/provision-dedicated-tenant-db.sh platform eastus2
```

This creates `intellescope-pg-platform` (Flexible Server, Postgres 16) in the
`Intellescope` resource group and prints a `DATABASE_URL`. Set a strong admin
password in the portal, then put the connection string in `.env.local`:

```bash
DATABASE_URL="postgresql://intellescope_admin:PASSWORD@intellescope-pg-platform.postgres.database.azure.com:5432/threat_intel?sslmode=require"
```

Apply migrations + seed:

```bash
DATABASE_URL="..." npm run db:provision:azure     # migrate deploy + multi-tenant seed + summary
# or for an empty production tenant set:
DATABASE_URL="..." npm run db:seed:empty
```

## 2. Deploy the app

```bash
# optional local smoke test (needs .env.local)
npm run azure:docker:build && npm run azure:docker:run

# deploy to Azure Container Apps (builds image in ACR, no local Docker needed)
npm run azure:deploy
```

`azure:deploy` runs `scripts/azure-app-deploy.sh`, which:

1. Ensures the `Intellescope` resource group, `intellescopeacr` registry, and
   `intellescope-env` Container Apps environment.
2. Builds the image remotely with `az acr build` (Dockerfile → Next.js standalone).
3. Creates/updates the `intellescope-app` Container App with secrets + env from `.env.local`.
4. Sets `NEXTAUTH_URL` to your custom domain if provided, else the Azure FQDN.

Secrets pulled from `.env.local` (only what's set is applied):

| Variable | Purpose |
|----------|---------|
| `DATABASE_URL` | Azure Postgres connection string (`sslmode=require`) |
| `AUTH_SECRET` | NextAuth session signing (auto-generated if missing) |
| `SECRETS_ENCRYPTION_KEY` | Encrypted connector credentials in Postgres |
| `ENTRA_TENANT_ID` / `ENTRA_CLIENT_ID` / `ENTRA_CLIENT_SECRET` | Enterprise SSO (optional) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Lookup Google OAuth (optional) |
| `MICROSOFT_CLIENT_ID` / `MICROSOFT_CLIENT_SECRET` / `MICROSOFT_TENANT_ID` | Lookup Microsoft OAuth (optional; tenant usually `common`) |
| `VIRUSTOTAL_API_KEY` / `GREYNOISE_API_KEY` / `ABUSEIPDB_API_KEY` | Platform enrichment (optional) |

Override defaults with env vars (see the script header): `AZURE_REGION`,
`AZURE_RESOURCE_GROUP`, `AZURE_CONTAINER_APP`, etc.

## 3. Custom domain — intellescope.io

Set `APP_CUSTOM_DOMAIN` before deploying to print the exact DNS records:

```bash
APP_CUSTOM_DOMAIN=intellescope.io NEXTAUTH_URL=https://intellescope.io npm run azure:deploy
```

Then, at **Namecheap** (Advanced DNS), add the records the script prints:

- `CNAME  www  → <app>.<region>.azurecontainerapps.io`
- `TXT    asuid.intellescope  → <verification id>`
- Apex (`intellescope.io`): use Namecheap's **ALIAS/ANAME** (or a `www` redirect)
  since apex CNAMEs aren't allowed. Simplest: bind `www.intellescope.io` and add
  a Namecheap URL redirect from apex → `www`.

Bind + issue the managed certificate:

```bash
az containerapp hostname add  --name intellescope-app --resource-group Intellescope --hostname www.intellescope.io
az containerapp hostname bind --name intellescope-app --resource-group Intellescope --hostname www.intellescope.io --environment intellescope-env --validation-method CNAME
```

After the cert is issued (a few minutes), confirm `NEXTAUTH_URL` matches the
public URL and re-run `npm run azure:deploy` if you changed it.

## 4. Entra SSO redirect

Register the redirect URI in the Entra app registration:

```
https://intellescope.io/api/auth/callback/azure-ad
```

Set `DEMO_LOGIN_ENABLED=0` on the app for a customer-facing production instance.

## 5. Production hardening

- `FEDRAMP_MODE=1`, `DEMO_LOGIN_ENABLED=0`, Entra MFA via Conditional Access — see [fedramp-security.md](./fedramp-security.md)
- Strict RLS is applied by `db:migrate:deploy` (`20260627000001_rls_strict`) — see [tenant-isolation.md](./tenant-isolation.md)
- Dedicated per-customer DB + app: re-run the provisioning script with a customer slug and deploy a second Container App with that `DATABASE_URL`

## Local development

Local `npm run dev` uses Docker Postgres directly:

```bash
docker compose up -d
DATABASE_URL=postgresql://postgres:dev@localhost:5432/threat_intel npm run dev:fast
```
