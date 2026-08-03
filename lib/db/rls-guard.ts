// Startup / first-query assertion that STRICT row-level security is active.
//
// Why this exists: the base RLS migration (20260618000001_rls) FAILS OPEN — an
// unset app.tenant_id returns EVERY tenant's rows. Only the strict migration
// (20260627000001_rls_strict) adds FORCE ROW LEVEL SECURITY + a USING clause
// with no NULL/empty bypass, making an unset GUC return zero rows (fail closed).
// That means tenant isolation depends on one specific migration having run — a
// dependency that is invisible at runtime and one bad deploy away from being
// off, with nothing to signal it.
//
// This guard removes that silent dependency: the very code path that relies on
// RLS (withTenantContext) verifies RLS before it runs its first tenant-scoped
// query. It distinguishes two failure modes:
//   - FATAL (policy absent / RLS disabled / FORCE missing): the strict policy is
//     not in place, so an unset GUC would FAIL OPEN. Always a hard refusal.
//   - UNENFORCED (policy present but the connection role has BYPASSRLS): the
//     policy exists but no one is subject to it, so RLS is decorative. This does
//     NOT leak on its own — app-layer `where: { tenantId }` filters still isolate
//     — so by default it WARNS (turning the guard on won't take down an app that
//     correctly relies on the app filter). Set RLS_GUARD_REQUIRE_ENFORCING_ROLE=1
//     to make this fail closed too, once the DB role is set NOBYPASSRLS.
//
// Two discriminators, both unspoofable by application code:
//   - relforcerowsecurity on a tenant-scoped canary table: the base migration
//     only ENABLEs RLS; the strict migration adds FORCE. True ONLY post-strict.
//   - current_user's rolsuper/rolbypassrls: whether the policy is even enforced.
//     (Checking FORCE alone proves the policy EXISTS; the role check proves it
//     APPLIES. A migration ledger cannot tell you the latter.)

import { Prisma } from "@prisma/client";
import type { DbClient } from "./transaction-context";

/** A tenant-scoped table covered by BOTH RLS migrations. */
export const RLS_CANARY_TABLE = "Indicator";

export interface RlsGuardState {
  /** RLS ENABLEd on the canary table (base migration). */
  relrowsecurity: boolean;
  /** FORCE ROW LEVEL SECURITY on the canary table (strict migration only). */
  relforcerowsecurity: boolean;
  /**
   * The connection's current_user is a superuser or has BYPASSRLS. Such a role
   * IGNORES every policy — including FORCE — so the strict policy would be
   * present but never enforced. A missing `where: { tenantId }` on any read
   * would then still return every tenant's rows.
   */
  roleBypassesRls: boolean;
}

export type RlsGuardVerdict =
  | { ok: true }
  // FATAL: the strict policy is absent/broken, so an unset GUC would FAIL OPEN
  // (return every tenant). This is always a hard refusal — and note it currently
  // PASSES on our DBs (FORCE is applied), so enabling the guard causes no outage.
  | { ok: false; severity: "fatal"; message: string }
  // UNENFORCED: the strict policy exists but the connection role bypasses it
  // (superuser / BYPASSRLS), so RLS is a decorative backstop. This does NOT mean
  // data leaks today — app-layer `where: { tenantId }` filters still isolate
  // (see loadTenantCore) — it means the DB-level second layer is off. Downgraded
  // to a warning by default so turning the guard on does not take down an app
  // that is currently (correctly) relying on the app filter. Flip to hard-fail
  // with RLS_GUARD_REQUIRE_ENFORCING_ROLE=1 once the role is set NOBYPASSRLS.
  | { ok: false; severity: "unenforced"; message: string };

/**
 * Pure classifier — no throwing, no env, no I/O — so it can be unit-tested
 * against a real Postgres engine's catalog output (see
 * tests/platform-rls-enforcement.test.ts).
 */
export function inspectStrictRls(
  state: RlsGuardState | undefined
): RlsGuardVerdict {
  if (!state) {
    return {
      ok: false,
      severity: "fatal",
      message: `RLS guard: canary table "${RLS_CANARY_TABLE}" not found — refusing to serve tenant-scoped queries`,
    };
  }
  if (!state.relrowsecurity) {
    return {
      ok: false,
      severity: "fatal",
      message: `RLS guard: ROW LEVEL SECURITY is disabled on "${RLS_CANARY_TABLE}" — refusing to serve tenant-scoped queries`,
    };
  }
  if (!state.relforcerowsecurity) {
    return {
      ok: false,
      severity: "fatal",
      message:
        `RLS guard: strict RLS migration not applied (FORCE ROW LEVEL SECURITY ` +
        `absent on "${RLS_CANARY_TABLE}"); the base policy FAILS OPEN — refusing ` +
        `to serve tenant-scoped queries`,
    };
  }
  if (state.roleBypassesRls) {
    return {
      ok: false,
      severity: "unenforced",
      message:
        `RLS guard: the database connection role bypasses RLS (superuser or ` +
        `BYPASSRLS); the strict tenant_isolation policy is present but NOT ` +
        `enforced. Isolation currently rests entirely on app-layer tenant ` +
        `filters. Set the role NOBYPASSRLS to activate the DB-level backstop ` +
        `(then set RLS_GUARD_REQUIRE_ENFORCING_ROLE=1 to fail closed on regression).`,
    };
  }
  return { ok: true };
}

function requireEnforcingRole(): boolean {
  return process.env.RLS_GUARD_REQUIRE_ENFORCING_ROLE === "1";
}

// Per-isolate memo. A resolved verdict (ok, or unenforced-and-warned) is cached
// forever; a FATAL/thrown verdict is NOT cached, so a later request re-verifies
// once fixed while every request keeps failing closed until then.
let verified: Promise<void> | null = null;
let warnedUnenforced = false;

/** Test-only: drop the memo so each test observes a fresh verification. */
export function resetStrictRlsGuardCacheForTests(): void {
  verified = null;
  warnedUnenforced = false;
}

export async function assertStrictRlsActive(db: DbClient): Promise<void> {
  if (verified) return verified;
  const attempt = (async () => {
    // current_user, relforcerowsecurity, and relrowsecurity are all invariant
    // across a connection pool (every pooled backend authenticates as the same
    // DATABASE_URL role, and the table flags are catalog-global), so verifying
    // once per isolate is sound even under PgBouncer transaction pooling. The
    // app.tenant_id GUC set later by withTenantContext is txn-local, which is
    // also pooling-safe.
    const rows = await db.$queryRaw<RlsGuardState[]>(
      Prisma.sql`
        SELECT
          relrowsecurity,
          relforcerowsecurity,
          COALESCE(
            (SELECT rolsuper OR rolbypassrls
             FROM pg_roles WHERE rolname = current_user),
            false
          ) AS "roleBypassesRls"
        FROM pg_class
        WHERE relname = ${RLS_CANARY_TABLE}
          AND relnamespace = 'public'::regnamespace
      `
    );
    const verdict = inspectStrictRls(rows[0]);
    if (verdict.ok) return;
    if (verdict.severity === "fatal" || requireEnforcingRole()) {
      throw new Error(verdict.message);
    }
    // Unenforced role, soft mode: warn once, then allow (app-layer filters hold).
    if (!warnedUnenforced) {
      warnedUnenforced = true;
      console.warn(verdict.message);
    }
  })();
  verified = attempt;
  // Don't let a fatal/thrown verdict poison the cache permanently.
  attempt.catch(() => {
    if (verified === attempt) verified = null;
  });
  return attempt;
}
