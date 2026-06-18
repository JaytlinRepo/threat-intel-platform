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
