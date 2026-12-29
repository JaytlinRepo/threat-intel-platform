# Routine review — persistence / db / jobs / prisma / outcome-ledger (2026-12-29)

Focus area (Tuesday): `lib/persistence`, `lib/db`, `lib/jobs`, `prisma/`,
`lib/outcome-ledger`.

No code was changed. The findings below are tenant-isolation / RLS gaps whose
fixes are schema migrations touching architectural commitment §5 (strict
per-tenant isolation) — out of scope for an unambiguous *local* fix, and not
executable here (no database; migrations must not be run in this environment).
They are listed for a maintainer to schedule, with exact remediation SQL.

Verification on this tree: `npm run typecheck` clean. `npm test` has **4
pre-existing failures that predate this review and are outside the focus area**
(all in `lib/enrichment` / feed discovery — Wednesday's area), unaffected by
this doc-only change:

- `tests/enrichment-source-timeout.test.ts` (×2) — the OTX default was bumped
  `DEFAULT_OTX_SOURCE_TIMEOUT_MS = 28_000` in `lib/enrichment/source-timeout.ts`
  but the test still expects `20_000` (`docs/decisions.md §40` documents 20s).
  Stale test vs. a changed default — needs an owner decision on the intended
  OTX budget.
- `tests/alienvault-otx-retry.test.ts` (×1) — timing/abort retry assertion.
- `tests/feed-discover.test.ts` (×1) — requires third-party network (absent in
  this sandbox).

---

## HIGH — four OEM durable-store tables ship `ENABLE` RLS but never `FORCE` it (DB-level tenant backstop silently absent)

**Where:** `prisma/migrations/20260726180000_oem_durable_stores/migration.sql`
(creates `OemVerdict`, `OemBatchJob`, `OemIdempotencyKey`, `OemUniqueObservable`);
repositories in `lib/oem/{verdict-store,metering,batch,idempotency}.ts`.

**The defect.** Every other tenant-scoped table in the schema is locked with the
full four-step recipe — `ENABLE ROW LEVEL SECURITY` → `DROP POLICY IF EXISTS` →
`CREATE POLICY tenant_isolation` → **`FORCE ROW LEVEL SECURITY`**. The
`oem_durable_stores` migration performs the first three steps for all four tables
but **omits the final `FORCE`**:

```sql
ALTER TABLE "OemVerdict" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "OemVerdict"
  USING ("tenantId" = current_setting('app.tenant_id', true))
  WITH CHECK ("tenantId" = current_setting('app.tenant_id', true));
-- no `ALTER TABLE "OemVerdict" FORCE ROW LEVEL SECURITY;`  <-- missing
```

(identical omission for `OemBatchJob`, `OemIdempotencyKey`,
`OemUniqueObservable`).

This is the exact omission class the project has hit and fixed before — the
`production_multi_tenant` migration comments *"Strict RLS on new tables +
TenantAsset (missed in rls_strict batch)"* and adds the `FORCE` step in a loop.
The **next day's** migration (`20260726190000_oem_verdict_outcomes`) does it
correctly: `OemVerdictOutcome` gets `ENABLE` + policy + `FORCE`. So the four
`oem_durable_stores` tables are an internal inconsistency, not a deliberate
exception — and `docs/decisions.md §42` explicitly states these stores are
*"Postgres + RLS"*, which is the property `FORCE` provides.

**Why `ENABLE` without `FORCE` is not enough (Postgres semantics).**
`ENABLE ROW LEVEL SECURITY` applies policies to every role **except the table
owner** (and superusers / `BYPASSRLS` roles). `FORCE ROW LEVEL SECURITY` is what
extends enforcement to the owner. In the standard single-role Prisma deployment —
where the app's `DATABASE_URL` role also owns the tables it migrated — the
`tenant_isolation` policy on these four tables is therefore **never enforced at
the database level**. Isolation rests entirely on the application-layer
`where: { tenantId }` filters.

**Why the existing RLS guard does not catch it.** `lib/db/rls-guard.ts`
(`assertStrictRlsActive`) proves strict RLS using a single canary table,
`RLS_CANARY_TABLE = "Indicator"`, which *is* `FORCE`'d. The guard passes and
reports strict RLS active, while these four OEM tables have no enforced policy —
the failure is invisible at runtime, which is precisely the "one bad deploy away
from being off, with nothing to signal it" scenario the guard's own header warns
about.

**Concrete failure path.**

1. Production runs with the app connecting as the (owner) `DATABASE_URL` role —
   the common Prisma setup, and the one `FORCE`-everywhere was adopted to defend
   (see the `rls_strict` guard rationale).
2. A future (or refactored) query against any of the four OEM tables omits the
   `where: { tenantId }` clause and relies on RLS to scope — a reasonable
   assumption given `§42` says these are RLS-isolated and every sibling table is
   `FORCE`'d. Example shape: a verdict-id lookup `oemVerdict.findFirst({ where:
   { id } })` run inside `withTenantContext(A)`.
3. Because RLS is not enforced for the owner on these tables, the query returns
   **another tenant's** OEM verdict object / batch job / idempotency record /
   unique-observable meter — a cross-tenant disclosure on the public reach layer
   (`§43`), with no second layer to stop it.

Today no such unfiltered query exists — `lib/oem/verdict-store.ts` et al. all
carry explicit `where: { tenantId }` — so there is **no active leak**. The
finding is that the DB-level backstop the codebase deliberately builds (and `§42`
advertises) is absent on exactly these four tables, and nothing in CI or the
runtime guard would flag a future query that trusts it.

**Not fixed because:** the remediation is a schema migration (commitment §5
behavior) that cannot be executed or validated against a live database in this
environment. Proposed fix, verbatim-mirroring the shipped `OemVerdictOutcome`
migration:

```sql
-- prisma/migrations/<ts>_oem_durable_stores_force_rls/migration.sql
ALTER TABLE "OemVerdict" FORCE ROW LEVEL SECURITY;
ALTER TABLE "OemBatchJob" FORCE ROW LEVEL SECURITY;
ALTER TABLE "OemIdempotencyKey" FORCE ROW LEVEL SECURITY;
ALTER TABLE "OemUniqueObservable" FORCE ROW LEVEL SECURITY;
```

And a no-DB regression guard in `tests/prisma-migrations.test.ts` (mirroring the
existing `VerdictLedgerEntry` / `PendingIndicatorEnrichment` cases), asserting
the `oem_durable_stores` migration text contains `FORCE ROW LEVEL SECURITY` for
each of the four tables — ideally generalized to: every tenant-scoped model that
`ENABLE`s RLS in any migration also `FORCE`s it.

---

## LOW — `listUnrevealedScoredBefore` has no application-layer tenant filter

**Where:** `lib/outcome-ledger/prisma-repository.ts`
(`PrismaOutcomeLedgerRepository.listUnrevealedScoredBefore`), consumed by
`lib/outcome-ledger/join-job.ts` (`listMaturedForJoin`) and
`lib/jobs/run-oracle-join.ts`.

**The observation.** Unlike the sibling methods in the same class
(`applyOutcome`, `getOutcome`, `recordBatch` all carry `where: { tenantId }` —
`applyOutcome` even comments *"Defense in depth: filter by tenantId even though
RLS also scopes the session"*), this read filters only on
`outcomeDisposition`/`scoredAt`:

```ts
const rows = await getDb().verdictLedgerEntry.findMany({
  where: { outcomeDisposition: null, scoredAt: { lte: before } },
  orderBy: { scoredAt: "asc" },
  take: limit,
});
```

It is always called inside `withTenantContext(tenant.id)`, and
`VerdictLedgerEntry` *is* `FORCE`'d, so under the intended `NOBYPASSRLS`
production role it is correctly scoped. But `rls-guard.ts` explicitly tolerates
a `BYPASSRLS`/owner role as a *warning* on the stated guarantee that
*"app-layer `where: { tenantId }` filters still isolate."* This query has no such
filter, so in that tolerated posture `listMaturedForJoin` for tenant A would pull
**every** tenant's unrevealed matured verdicts (up to `limit = 5000`).

**Impact is limited (why LOW):** the subsequent `applyOracleOutcomes` writes each
label using the row's own `verdict.tenantId`, and the oracle feeds are public /
tenant-agnostic, so labels still land on the correct rows — no user-visible
cross-tenant disclosure and no data corruption. The practical effect in the
degraded posture is work mis-attribution / `limit` starvation across tenants, not
a leak.

**Suggested fix (local, 1 line):** add `tenantId` to the `where` to match the
defense-in-depth pattern already used by every other method in the class.
Requires threading the tenantId into the repository call (the job already knows
it from the `withTenantContext` loop). Left unfixed as it is a cross-file
signature change rather than a strictly local edit, and the correct ergonomics
(pass `tenantId`, or read it back from the session) is a small design choice.
