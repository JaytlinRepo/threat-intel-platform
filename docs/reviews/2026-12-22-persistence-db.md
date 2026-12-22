# Routine review — persistence / db / jobs / prisma / outcome-ledger (2026-12-22)

Focus area (Tuesday): `lib/persistence`, `lib/db`, `lib/jobs`, `prisma/`,
`lib/outcome-ledger`.

No code was changed. Both findings below touch architectural commitments —
RBAC (finding 1) and strict per-tenant isolation (finding 2) — which
`CLAUDE.md` requires to go through plan mode rather than a drive-by fix, so they
are listed here for a maintainer to schedule. Each has a concrete, local
recommended fix.

Verification on the `dev` base (no edits made, so this is the pristine
baseline): `npm run typecheck` clean. `npm test` — 2833 passed, 4 skipped,
**4 pre-existing failures unrelated to this review** and outside its focus area
(`tests/alienvault-otx-retry.test.ts`, `tests/enrichment-source-timeout.test.ts`
×2, `tests/feed-discover.test.ts` — all network-/timing-/env-dependent paths in
`lib/enrichment` + feed discovery, failing on a clean checkout before any
change).

The bulk of the area is in good shape: the RLS tenant-context discipline
(`getDb()` inside `withTenantContext`), the transaction/HTTP boundary split in
the scheduled jobs, the append-only evidence path, and the cross-tenant
exceptions (vendor / IDE-brief / CVE caches, anonymized calibration samples,
public share-link resolution) are all consistent and correctly reasoned.

---

## HIGH (security / RBAC) — `setUserPermissionsAction` authorizes on a client-supplied role

**Where:** `lib/persistence/team-actions.ts:12-20`.

**The defect.** The permission gate is evaluated against `input.actorRole`, a
field supplied by the caller in the action input — not against the authenticated
user's real role:

```ts
export async function setUserPermissionsAction(input: {
  actorId: string;
  actorRole: Role;          // <-- caller-controlled
  userId: string;
  patch: Partial<Pick<User, "canRead" | "canEdit" | "canSubmitIndicators">>;
}): Promise<User | null> {
  if (!can(input.actorRole, "user.manage")) {   // <-- trusts the input, not the session
    throw new Error("Permission denied");
  }
  ...
  const ctx = await resolvePersistenceContext({ actorId: input.actorId });
  ...
}
```

`resolvePersistenceContext` (`lib/auth/resolve-tenant.ts:50-72`) is the only
other identity check. It verifies `input.actorId === session.userId` and derives
`tenantId` from the session, but it returns **only** `{ tenantId, actorId }` —
it discards the authoritative `session.role` that `SessionAuth`
(`resolve-tenant.ts:11-15`) already carries. Nothing downstream ever compares
the claimed `actorRole` to the real role.

**Concrete failure path.** This is an exported `"use server"` function, so it is
a reachable server-action endpoint regardless of whether a component imports it
(it currently has no in-repo caller — see note below). An authenticated
non-admin user invokes it directly with their own session `userId` and a forged
admin role:

```
setUserPermissionsAction({
  actorId: <their own session userId>,   // passes actorId === session.userId
  actorRole: "admin",                    // forged — passes can(…, "user.manage")
  userId: <any non-admin user in their tenant>,
  patch: { canEdit: true, canSubmitIndicators: true },
})
```

`updateUserPermissions` (`lib/persistence/repositories/users.ts:34-58`) only
refuses targets whose **existing** role is `admin`, so the attacker can grant
themselves `canEdit` / `canSubmitIndicators` (submission is gated on
`canSubmitIndicators` per decisions §11) or revoke any colleague's permissions
within their tenant. Vertical + horizontal privilege escalation gated entirely
on a client-controlled string.

**Related, broader pattern (not fixed here).** The path the UI actually uses is
`store.ts → syncUpdateUserPermissions → updateUserPermissionsPersistenceAction`
(`lib/persistence/actions.ts:481-491`), which has **no** `can("user.manage")`
check at all — it relies on the client store to gate. That is consistent with
the rest of `actions.ts` (none of the ~25 persistence actions enforce RBAC
server-side; they verify only session identity + tenant), so it reads as a
deliberate "RBAC enforced at the store/UI layer" stance rather than a one-off
bug. `team-actions.ts` is the outlier that *intends* to gate server-side and
does it wrong — which is why it is the clear finding.

**Why not fixed here.** RBAC is a listed architectural commitment; `CLAUDE.md`
requires plan mode for changes that touch it. The correct fix also needs a
decision for the no-session fallback branch of `resolvePersistenceContext`.

**Recommended fix.** Derive the actor's role from the authenticated session,
never from the input: have `resolvePersistenceContext` (or a sibling) return the
session `role`, check `can(session.role, "user.manage")`, and drop the
`actorRole` field from the input shape. In the non-session fallback
(`!strictDataSecurityEnabled()`), look the role up from the DB for `actorId`
rather than trusting the caller. Decide whether to also route the live
`updateUserPermissionsPersistenceAction` path through the same server-side gate,
or to delete the now-redundant/orphan `setUserPermissionsAction`.

---

## MEDIUM (tenant isolation, defense-in-depth) — four OEM tables have RLS enabled but not FORCEd

**Where:** `prisma/migrations/20260726180000_oem_durable_stores/migration.sql`
(models `OemVerdict`, `OemBatchJob`, `OemIdempotencyKey`, `OemUniqueObservable`
in `prisma/schema.prisma`).

**The defect.** All four tables get a correct `tenant_isolation` policy and
`ENABLE ROW LEVEL SECURITY`, but **not** `FORCE ROW LEVEL SECURITY`:

```sql
ALTER TABLE "OemVerdict" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "OemVerdict"
  AS PERMISSIVE FOR ALL TO PUBLIC
  USING ("tenantId" = current_setting('app.tenant_id', true))
  WITH CHECK ("tenantId" = current_setting('app.tenant_id', true));
-- no ALTER TABLE ... FORCE ROW LEVEL SECURITY
```

Postgres exempts a table's **owner** from RLS policies unless `FORCE ROW LEVEL
SECURITY` is set — this is independent of the `BYPASSRLS` role attribute. The
app connects as the role that owns these tables (it ran the migrations), which
is exactly why the strict migration (`20260627000001_rls_strict`) and the
`lib/db/rls-guard.ts` design hinge on `relforcerowsecurity`: FORCE is what makes
the policy apply to the owning app connection. Every other tenant-scoped table
is FORCEd — including `OemVerdictOutcome`, FORCEd one migration later in
`20260726190000` — and the follow-up migration `20260804120000` exists precisely
to add FORCE to a table (`PendingIndicatorEnrichment`) that shipped without it.
These four were simply missed.

**Concrete scenario.** In the intended production posture (app role set
`NOBYPASSRLS`, `RLS_GUARD_REQUIRE_ENFORCING_ROLE=1`), the DB-level isolation
backstop that fires for `Indicator`, `Evidence`, `VerdictLedgerEntry`, etc.
(an unset/foreign `app.tenant_id` → zero rows) does **not** fire for these four
OEM tables: the owner connection bypasses the non-FORCEd policy. The platform's
§42/§43 posture states these live OEM stores are "Postgres + RLS"; for these
four, the DB half of that guarantee is absent.

**Not exploitable today (why it's defense-in-depth, not HIGH).** Every OEM query
in `lib/oem/{verdict-store,batch,metering,idempotency}.ts` runs inside
`withTenantContext` and additionally carries an explicit `where: { tenantId }`
(e.g. the unique-observable billing counts at `lib/oem/metering.ts:115,124,149`).
So the app-layer filter isolates correctly even with RLS unenforced; no
cross-tenant read/billing leak is reachable through the current code. The gap is
that these tables lack the second-layer DB backstop every sibling table has, so
a future query that omits the `tenantId` filter would fail *open* here while it
fails *closed* everywhere else.

**Why not fixed here.** Strict per-tenant isolation is a listed architectural
commitment (§5); schema/RLS changes go through plan mode per `CLAUDE.md`, and a
migration cannot be verified in this review (no database available).

**Recommended fix.** Add a follow-up migration mirroring
`20260804120000_pending_indicator_enrichment_rls`:

```sql
ALTER TABLE "OemVerdict"          FORCE ROW LEVEL SECURITY;
ALTER TABLE "OemBatchJob"         FORCE ROW LEVEL SECURITY;
ALTER TABLE "OemIdempotencyKey"   FORCE ROW LEVEL SECURITY;
ALTER TABLE "OemUniqueObservable" FORCE ROW LEVEL SECURITY;
```

This is safe to apply: every existing OEM query already runs under a tenant
context with `app.tenant_id` set, so FORCE changes no current behavior — it only
restores the backstop. Consider also extending `tests/platform-rls-enforcement.test.ts`
(or `prisma-migrations.test.ts`) to assert FORCE on the OEM tables so a future
table can't regress the same way.

---

## Checked and clean (suspected bug classes that did NOT apply)

- **Bare `prisma` inside a tenant flow.** Only the three intentional cross-tenant
  caches use the bare client (`vendor-cache`, `ide-brief-cache`,
  `ide-cve-assessment-cache` — documented §35), plus the public/pre-tenant
  share-link and MCP-server repos (`lookup-share-repository`,
  `indicator-report-share-repository`, `mcp-server-repository`), which are
  resolved by public token with no tenant session and therefore correctly sit
  outside RLS. All 24 tenant-scoped repos use `getDb()`.
- **Indicator global-PK / deterministic-id collision (§47 class).** The
  `ind_auto_<digest>` id is tenant-independent, but it is produced only in the
  in-memory store (`lib/store.ts`); the persistence ingest paths never `create`
  an indicator with it (`applyWorkspaceObservationScoring` only updates existing
  rows), and feed ingest uses random ids — so no cross-tenant PK collision is
  reachable.
- **Evidence append-only (§30).** `evidence.ts` only reads or writes retraction
  fields; no in-place claim mutation anywhere in the area.
- **Transaction / HTTP boundaries.** Every scheduled job
  (`run-scheduled-connector-syncs`, `run-pending-indicator-enrichment`,
  `run-integration-sync`, `run-oracle-join`, `run-verdict-ledger-snapshot`)
  runs vendor/oracle HTTP strictly outside `withTenantContext`; DB phases are
  short txns.
- **Outcome-ledger (§39).** Snapshot and oracle-join iterate tenants and wrap
  each per-tenant phase in `withTenantContext`; anonymized calibration samples
  are the only cross-tenant write and carry no tenant identifiers; metrics math
  (`metrics.ts`) is correct over the closed 3-value disposition enum.
- **Unbounded/N+1.** Tenant hydration `findMany`s are capped on growth tables
  (evidence 25k, events/audit 5k); the pending-enrichment "claim" is a non-atomic
  read but enrichment is idempotent and §42 documents it as not-a-real-queue.
