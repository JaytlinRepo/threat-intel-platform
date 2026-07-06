# Light local development

Use this when `npm run dev` makes your Mac slow. The goal: **one process on your machine**, **Postgres on localhost**, **optional skip of slow Azure LLM calls**.

## Quick start

```bash
cp env/local.env.example .env.local
# Edit .env.local — at minimum set AUTH_SECRET=$(openssl rand -hex 32)

npm run db:local:provision   # Docker Postgres + migrations + login user
npm run dev:local            # starts dev server (no .next wipe)
```

Open http://localhost:3001

## What makes local dev heavy

| Cause | Fix |
|-------|-----|
| `DATABASE_URL` → Azure Postgres | Use local Docker: `postgresql://postgres:dev@localhost:5432/threat_intel` |
| Azure OpenAI brief (~45–50s) | `IDE_BRIEF_DETERMINISTIC_ONLY=1` in `.env.local` |
| `dev:fast` deletes `.next` every start | Use `dev:local` or `dev:fast` (cache kept); `dev:fast:clean` only when CSS breaks |
| Prisma Studio + SQLTools + Docker + dev server | Run **only** `npm run dev:local` while coding |
| Full test suite before dev | Use `dev:local`, not `npm run dev` |

## Scripts

| Command | What it does |
|---------|----------------|
| `npm run dev:local` | Checks env, starts Docker Postgres if needed, runs Next.js **without** clearing `.next` |
| `npm run dev:fast` | Next.js only (no cache wipe) |
| `npm run dev:fast:clean` | Wipes `.next` then starts (use if styles look broken) |
| `npm run db:local:up` | `docker compose up -d` |
| `npm run db:local:provision` | Migrate + seed empty tenant + provision Lookup login user |
| `npm run db:cursor:connect` | SQLTools — prefer after switching to local `DATABASE_URL` |

## Azure vs local database

| | Local Docker | Azure `intellescope-pg-dev` |
|--|--------------|----------------------------|
| Speed | Fast | Network latency on every query |
| Firewall | None | Your IP must be allowlisted |
| Data | Your machine only | Shared dev environment |
| Best for | Daily coding | Shared testing, demos |

Keep a separate `.env.dev.local` for Azure deploy secrets. Do **not** point `.env.local` at Azure unless you need shared dev data.

## When you need real LLM briefs locally

Unset or remove:

```bash
IDE_BRIEF_DETERMINISTIC_ONLY=0
```

Ensure `AZURE_OPENAI_*` is set. Expect ~45–50s per brief synthesis.

## Cloud alternative (zero local CPU)

Skip local dev entirely — push to `dev` and use **https://dev.intellescope.io**. See `docs/environments.md`.

## Tooling rule of thumb

**While `dev:local` is running, do not also run:**

- `npx prisma studio`
- SQLTools heavy queries
- Extra Docker containers you do not need
- `npm test -- --watch` in the same terminal session

Use SQLTools or Prisma Studio **instead of** the dev server, not alongside it.
