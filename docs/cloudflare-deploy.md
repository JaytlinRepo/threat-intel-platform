# Cloudflare deploy — fixed URLs

## Do not change the account subdomain

The Cloudflare account **workers.dev subdomain is fixed at `app-demo`**.

Set once in: **Cloudflare dashboard → Workers & Pages → Account details → Subdomain**.

**Do not rename it again.** It is shared by every Worker on this account. Changing it breaks all published links.

## Canonical production URLs

| App | Worker name | URL |
|-----|-------------|-----|
| ThreatGrid | `threatgrid` | https://threatgrid.app-demo.workers.dev |
| AthleteWell | `athletewell` | https://athletewell.app-demo.workers.dev |

URL pattern: `https://{worker-name}.app-demo.workers.dev`

## Deploy ThreatGrid

```bash
npm run cf:deploy
```

`cf:deploy` runs `scripts/guard-cloudflare-subdomain.mjs` first and aborts if the account subdomain is not `app-demo`.

### Production Postgres (Phase B)

**Recommended:** run Prisma + `DATABASE_URL` on **Azure Container Apps** (see [azure-deploy.md](./azure-deploy.md)). The Cloudflare Worker hosts the edge UI and proxies persistence when `PERSISTENCE_API_URL` is set — Prisma is stripped from the Worker bundle (`npm run cf:deploy`).

Scheduled jobs and tenant persistence on the Worker require either:

- `PERSISTENCE_API_URL` → Azure API tier (preferred), or
- `DATABASE_URL` on a **paid** Workers plan (bundle exceeds free-tier 3 MiB with Prisma).

1. Provision Azure Database for PostgreSQL (or compatible Postgres).
2. Apply migrations: `DATABASE_URL=... npm run db:migrate:deploy`  
   If the server was initialized with `db push`, run `npm run db:baseline-existing` first.
3. Seed empty tenant: `DATABASE_URL=... npm run db:seed:empty`
4. Set Worker secrets (dashboard or `wrangler secret put`):

```bash
npx wrangler secret put DATABASE_URL
npx wrangler secret put SECRETS_ENCRYPTION_KEY   # encrypted connector secrets (with DATABASE_URL)
npx wrangler secret put AUTH_SECRET              # Entra SSO session signing
npx wrangler secret put ENTRA_TENANT_ID          # optional — enterprise sign-in
npx wrangler secret put ENTRA_CLIENT_ID
npx wrangler secret put ENTRA_CLIENT_SECRET
npx wrangler secret put DEMO_LOGIN_ENABLED         # set to 0 on production (hide demo personas)
npx wrangler secret put CRON_SECRET              # optional — manual /api/cron/* triggers
npx wrangler secret put VIRUSTOTAL_API_KEY       # platform enrichment (operator-held)
npx wrangler secret put GREYNOISE_API_KEY
npx wrangler secret put ABUSEIPDB_API_KEY
```

Validate local `.dev.vars` before deploy: `npm run cf:persistence:check`

**Multi-tenant / blast radius:** shared demo uses one Postgres with RLS; enterprise customers can use dedicated DB + Worker — see [tenant-isolation.md](./tenant-isolation.md). Apply strict RLS in prod: `npm run db:migrate:deploy` (includes `20260627000001_rls_strict`).

**FedRAMP alignment:** set `FEDRAMP_MODE=1`, disable demo login, and configure Entra MFA via Conditional Access — see [fedramp-security.md](./fedramp-security.md).

For local `wrangler dev` / deploy builds, copy `.dev.vars.example` → `.dev.vars` and fill in the same values.

### Scheduled jobs (cron)

`worker.ts` wraps the OpenNext worker and registers Cloudflare cron triggers:

| Schedule (UTC) | Job | Purpose |
|----------------|-----|---------|
| `0 * * * *` | `connector-sync` | Pull Splunk ES, Microsoft Defender, and CrowdStrike Falcon for active, authenticated connectors |

Vendor enrichment is **view-driven**: indicators refresh when an analyst opens them and vendor data is older than `ENRICHMENT_AUTO_REFRESH_DAYS` (default 7). Unviewed IOCs are not proactively re-enriched.

Manual trigger (requires `CRON_SECRET`):

```bash
curl -X POST "https://threatgrid.app-demo.workers.dev/api/cron/connector-sync" \
  -H "Authorization: Bearer $CRON_SECRET"
```


## Deploy AthleteWell

From `PersonalProjects/athletewell-guardian`:

```bash
npm run deploy
```

Keep worker `name` as `athletewell` in `wrangler.jsonc`.

## Safe to change

- Worker **name** in each project's `wrangler.jsonc` (updates only that app's hostname prefix)
- Application code and redeploys

## Not safe to change

- Account **subdomain** (`app-demo`) in the Cloudflare dashboard
- Renaming workers without updating bookmarks/docs
