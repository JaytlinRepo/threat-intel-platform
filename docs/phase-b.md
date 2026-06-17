# Phase B — Production-readiness

**Started:** 2026-06-16  
**Goal:** Replace the in-memory Zustand prototype with a sellable v1.0 — real persistence, auth, selective live integrations, and an API surface.

The adapter contract (`lib/connectors/`), enrichment pipeline (`lib/enrichment/`), and event model (`lib/events.ts`) are locked. Phase B is wiring, not redesign.

## Sequencing

| # | Workstream | Size | Status |
|---|------------|------|--------|
| 1 | **Postgres + Prisma** — schema, migrations, `tenantId` on every row | L | 🟡 Schema landed (`prisma/schema.prisma`); UI still on Zustand |
| 2 | **Repository layer** — `lib/persistence/` mirrors store mutations | L | ❌ Not started |
| 3 | **Entra ID SSO + SCIM** — replace mock login | L | ❌ Not started |
| 4 | **KMS secret storage** — move credentials out of localStorage | M | ❌ Not started |
| 5 | **Connector runtime** — Inngest scheduler, webhook receivers | M | ❌ Not started |
| 6 | **Read-only REST + GraphQL** | M | ❌ Not started |
| 7 | **Two live integrations** — pick from catalog per design partner | M each | ❌ Not started |
| 8 | **Immutable audit backend** | M | ❌ Not started |

## Persistence migration plan

### Schema (landed)

Core tables in `prisma/schema.prisma`:

- `Tenant` — isolation boundary
- `User`, `Indicator`, `Evidence`, `Case`, `Integration`
- `PlatformEvent`, `AuditEntry`

JSON columns hold nested shapes (chain of custody, case notes) until normalized in a follow-up migration.

### Cutover strategy

1. **Dual-write (optional)** — store mutations write Zustand + Postgres during transition.
2. **Repository swap** — `useStore` selectors call `lib/persistence/*` when `DATABASE_URL` is set.
3. **Seed command** — `prisma db seed` loads demo tenant from `lib/seed.ts` shapes.
4. **Remove Zustand seed** — session becomes server-fetched per tenant.

### Local development

```bash
# Start Postgres (example)
docker run --name tip-db -e POSTGRES_PASSWORD=dev -e POSTGRES_DB=threat_intel -p 5432:5432 -d postgres:16

# .env.local
DATABASE_URL="postgresql://postgres:dev@localhost:5432/threat_intel"

npm run db:generate
npm run db:push    # prototype — use db:migrate in prod
```

Until `USE_PERSISTENCE=1` (or similar) is implemented, the app ignores the database and behaves as today.

## What stays in the prototype layer

- Marketing landing + mock login (until Entra ships)
- Deterministic coach (`lib/coach.ts`)
- Seeded demo via `NEXT_PUBLIC_DEMO_DATA`

## References

- Roadmap: `docs/roadmap.md` § Phase B
- Connector contract: `docs/decisions.md` §12
- Enrichment: `docs/decisions.md` §13
