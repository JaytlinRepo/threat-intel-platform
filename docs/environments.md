# Dev and production environments

Intellescope runs three tiers:

| Tier | Where | URL | Database |
|------|-------|-----|----------|
| **Local** | `npm run dev:fast` | `http://localhost:3001` | `intellescope-pg-dev` (via `.env.dev.local`) |
| **Development** | Azure Container App | `https://dev.intellescope.io` | `intellescope-pg-dev` |
| **Production** | Azure Container App | `https://intellescope.io` | `intellescope-pg-platform` |

Both hosted environments share one resource group (`Intellescope`) and one container registry (`intellescopeacr`). Images are tagged `:dev` and `:production`.

## Local development

**Light local (recommended on your laptop):** see [local-dev-light.md](./local-dev-light.md).

```bash
cp env/local.env.example .env.local
npm run db:local:provision
npm run dev:local
```

**Classic local:**

```bash
docker compose up -d
cp .env.example .env.local
# DATABASE_URL=postgresql://postgres:dev@localhost:5432/threat_intel
npm run dev:fast
```

## Environment files

| File | Used by |
|------|---------|
| `.env.local` | Local dev; fallback for deploy scripts |
| `.env.dev.local` | `DEPLOY_ENV=dev` deploys |
| `.env.production.local` | `DEPLOY_ENV=production` deploys |

Copy from `env/dev.env.example` or `env/production.env.example`.

## Provision a hosted environment

```bash
# 1. Postgres
DEPLOY_ENV=dev ./scripts/provision-environment-db.sh
# → paste DATABASE_URL into .env.dev.local

# 2. Migrate + seed
DEPLOY_ENV=dev npm run db:provision:azure

# 3. Deploy
DEPLOY_ENV=dev npm run azure:deploy

# 4. DNS + custom domain (automated after records propagate):
#    ./scripts/setup-dev-custom-domain.sh --wait
#    Or manually at Namecheap — see script output for CNAME + TXT values.
```

Production uses the same flow with `DEPLOY_ENV=production` (defaults).

## npm scripts

```bash
npm run azure:deploy:dev          # DEPLOY_ENV=dev
npm run azure:deploy:production   # DEPLOY_ENV=production
npm run db:provision:dev          # migrate + seed dev DB
npm run db:provision:production   # migrate + seed prod DB
npm run test:stripe-checkout:e2e  # signup → Stripe test checkout → webhook (dev DB)
./scripts/setup-dev-custom-domain.sh --wait  # bind dev.intellescope.io after DNS
```

## CI/CD (GitHub Actions)

| Workflow | Trigger | Target |
|----------|---------|--------|
| `ci.yml` | PR + push to `main` | lint, typecheck, test, build |
| `deploy-development.yml` | push to `develop` or manual | dev Container App |
| `deploy-production.yml` | manual (`deploy` confirmation) | production |

### GitHub setup

1. Create branch `develop` for integration work.
2. In repo **Settings → Environments**, create `development` and `production`.
3. Add optional **required reviewers** on `production`.
4. Per environment, add secrets:

| Secret | Notes |
|--------|-------|
| `AZURE_CREDENTIALS` | Service principal JSON (`az ad sp create-for-rbac …`) |
| `DATABASE_URL` | Environment-specific Postgres connection string |
| `AUTH_SECRET` | `openssl rand -hex 32` — unique per environment |
| `SECRETS_ENCRYPTION_KEY` | Unique per environment |
| `VIRUSTOTAL_API_KEY` | Optional; copy from local |
| `GREYNOISE_API_KEY` | Optional |
| `ABUSEIPDB_API_KEY` | Optional |
| `AZURE_OPENAI_*` | Optional; coach / brief / agent synthesis (`AZURE_OPENAI_DEPLOYMENT_SONNET` for Sonnet 4.6) |
| `RESEND_API_KEY` | Resend API key (`re_…`) — transactional + notification email |
| `RESEND_WEBHOOK_SECRET` | Resend webhook signing secret (`whsec_…`) — bounce/complaint/failure alerts |
| `STRIPE_MODE` | `test` or `live` — selects which Stripe credential set is active |
| `STRIPE_SECRET_KEY_TEST` / `_LIVE` | Stripe secret key (sandbox / live); unsuffixed `STRIPE_SECRET_KEY` still works |
| `STRIPE_WEBHOOK_SECRET_TEST` / `_LIVE` | Stripe webhook signing secret |
| `STRIPE_PRICE_ID_PRO_MONTHLY_TEST` / `_LIVE` (and annual / Max) | Stripe Price IDs for Lookup Pro/Max |
| `STRIPE_PRICE_ID_ENTERPRISE_*_SEAT_*` + `STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_*` | Enterprise per-seat + metered overage catalog (sales-led) |
| `STRIPE_PORTAL_CONFIGURATION_ID_ENTERPRISE` | Customer Portal config for Enterprise seat changes |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY_TEST` / `_LIVE` | Stripe publishable key (client) |

`azure-app-deploy.sh` resolves the active mode via `scripts/stripe-env-defaults.sh` (same rules as `lib/stripe/env.ts`) and ships the unsuffixed names + `STRIPE_MODE` to Container Apps. Company production should use `STRIPE_MODE=live`.

| `PLATFORM_OPERATOR_EMAILS` | Ops alert recipients (bounces, cron failures) |

### Production safety guards

Destructive or live operations require an explicit confirmation token:

```bash
CONFIRM_PRODUCTION=I_UNDERSTAND
```

| Action | Guard |
|--------|--------|
| `./scripts/company-azure.sh deploy\|provision-db production` | Refuses without `CONFIRM_PRODUCTION` |
| Loading `.env.production.local` / `.env.company.production.local` via `load-env-file.mjs` | Same |
| `npm run db:migrate:deploy` when `DATABASE_URL` is a prod host | Same |
| `npm run db:reset:production` / `db:provision:production` | Same |
| Stripe live scripts (`--live` / `sk_live_`) | `CONFIRM_STRIPE_LIVE=I_UNDERSTAND` or `CONFIRM_PRODUCTION` |

Local `npm run dev` / `dev:fast` only merge `.env.dev.local` + `.env.local` — never company/personal production env files. Prod Postgres hosts (`intellescope-pg-platform`, `intellescope-pg-io-platform`) are rejected for local routing.

Example company prod deploy:

```bash
CONFIRM_PRODUCTION=I_UNDERSTAND ./scripts/company-azure.sh deploy production
```

`AZURE_CREDENTIALS` can live at repo level (shared SP with Contributor on `Intellescope` RG).

### Branch flow

```
feature/*  →  PR  →  develop  →  auto-deploy dev
                      ↓
                    main  →  manual production deploy
```

## Azure resource map

```
Intellescope (resource group)
├── intellescopeacr              # shared registry
├── intellescope-env             # production Container Apps environment
├── intellescope-app             # production app
├── intellescope-pg-platform     # production Postgres
├── intellescope-dev-env         # dev Container Apps environment
├── intellescope-app-dev         # dev app (scales to zero when idle)
└── intellescope-pg-dev          # dev Postgres
```

## Environment variables on the container

`INTELLESCOPE_ENV` is set to `development` or `production` so server code can branch behavior if needed.

Dev defaults: `min-replicas=0` (cost saving), demo login on, demo data on.

Production defaults: `min-replicas=1`, always on.
