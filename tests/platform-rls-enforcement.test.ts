import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import {
  inspectStrictRls,
  RLS_CANARY_TABLE,
  type RlsGuardState,
} from "@/lib/db/rls-guard";

// DB-LEVEL RLS ENFORCEMENT PROOF.
//
// This is the test the isolation suite (tests/platform-mcp-isolation.test.ts)
// could not be: it runs the ACTUAL row-level-security policy SQL against a real
// Postgres query planner and proves a tenant-A database session physically
// cannot SELECT tenant-B rows — no app code in the loop, no mock, no
// keyword-grep of the migration text.
//
// Why this closes the gap the other tests leave open:
//   - platform-mcp-isolation.test.ts proves the APP LAYER never redirects a
//     token's tenantId — but its persistence is a stub, so the DB never runs.
//   - prisma-migrations.test.ts only asserts the migration SQL *text* contains
//     "FORCE ROW LEVEL SECURITY" / "tenant_isolation" — a semantically-broken
//     USING clause would still pass.
//   - tenant-isolation.test.ts covers the app-layer assertTenantAllowed guard,
//     no DB.
// This test executes prisma/migrations/{20260618000001_rls,
// 20260627000001_rls_strict}/migration.sql VERBATIM and asserts the planner's
// behavior.
//
// Engine: @electric-sql/pglite — real Postgres compiled to WASM, in-process,
// supports policies / current_setting / roles. Needs NO Docker and NO postgres
// service, so it runs in the existing vitest suite (tests/setup.ts deletes
// DATABASE_URL; PGlite is independent of it) and in CI without new infra.
//
// Enforcement subtlety this test is careful about: PGlite's default user
// (postgres) is a SUPERUSER, and superusers ALWAYS bypass RLS. Seeding is done
// as that superuser (so both tenants' rows land regardless of policy), but every
// ASSERTION runs after `SET LOCAL ROLE app_role` — a NOSUPERUSER, non-owner role
// that is subject to the policy. Without the SET ROLE this test would pass
// vacuously while proving nothing.

const MIGRATIONS_DIR = join(
  __dirname,
  "..",
  "prisma",
  "migrations"
);

const BASE_RLS_SQL = readFileSync(
  join(MIGRATIONS_DIR, "20260618000001_rls", "migration.sql"),
  "utf8"
);
const STRICT_RLS_SQL = readFileSync(
  join(MIGRATIONS_DIR, "20260627000001_rls_strict", "migration.sql"),
  "utf8"
);

// Every table the two migrations touch. The base migration ALTERs each of these
// (a missing table would abort the DO block), so all must exist as stubs before
// the real SQL runs. Columns are the minimum the policies reference: id and
// "tenantId" (plus name on Tenant, which has no tenantId — its policy keys off
// id = app.tenant_id).
const RLS_TABLES = [
  "User",
  "Indicator",
  "Evidence",
  "Case",
  "Integration",
  "PlatformEvent",
  "AuditEntry",
  "PersonalApiKey",
  "IntegrationSecret",
  "ServicePrincipal",
  "WebhookSubscription",
  "SavedSearch",
  "Watchlist",
  "ThreatGroup",
  "Source",
  "IntelligenceRequirement",
  "Disposition",
] as const;

const TENANT_A = "tenant_a";
const TENANT_B = "tenant_b";

let db: PGlite;

// Run one query "as a tenant": inside a transaction, drop to the NOSUPERUSER
// app_role and set the txn-local app.tenant_id GUC exactly the way
// withTenantContext does in production (set_config(..., is_local => true)). The
// transaction is always rolled back so role/GUC never leak between assertions
// and seeded rows are untouched.
async function asTenant<T>(
  tenantId: string | null,
  fn: () => Promise<T>
): Promise<T> {
  await db.exec("BEGIN");
  try {
    await db.exec("SET LOCAL ROLE app_role");
    if (tenantId !== null) {
      await db.query("SELECT set_config('app.tenant_id', $1, true)", [tenantId]);
    }
    return await fn();
  } finally {
    await db.exec("ROLLBACK");
  }
}

beforeAll(async () => {
  db = await PGlite.create();

  // Stub schema: only the columns the policies key off.
  for (const table of RLS_TABLES) {
    if (table === "User") {
      await db.exec(`CREATE TABLE "User" (id TEXT PRIMARY KEY, "tenantId" TEXT);`);
    } else {
      await db.exec(
        `CREATE TABLE "${table}" (id TEXT PRIMARY KEY, "tenantId" TEXT);`
      );
    }
  }
  // Tenant registry table — keyed by id, no tenantId column.
  await db.exec(`CREATE TABLE "Tenant" (id TEXT PRIMARY KEY, name TEXT);`);

  // The role the app connects as in production is NOT a superuser and NOT the
  // table owner, so it is subject to RLS. Model that here.
  await db.exec("CREATE ROLE app_role NOSUPERUSER");
  await db.exec("GRANT USAGE ON SCHEMA public TO app_role");
  await db.exec(
    "GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_role"
  );

  // Apply the REAL migration SQL, in production order: base (fail-open) then
  // strict (fail-closed, FORCE, WITH CHECK). Final policy state is strict.
  await db.exec(BASE_RLS_SQL);
  await db.exec(STRICT_RLS_SQL);

  // Seed as the default superuser (bypasses RLS) so both tenants' rows exist
  // regardless of any GUC. One Indicator + one Disposition per tenant.
  await db.exec(`
    INSERT INTO "Tenant" (id, name) VALUES
      ('${TENANT_A}', 'Tenant A'),
      ('${TENANT_B}', 'Tenant B');
    INSERT INTO "Indicator" (id, "tenantId") VALUES
      ('ind_a', '${TENANT_A}'),
      ('ind_b', '${TENANT_B}');
    INSERT INTO "Disposition" (id, "tenantId") VALUES
      ('disp_a', '${TENANT_A}'),
      ('disp_b', '${TENANT_B}');
  `);
});

afterAll(async () => {
  await db?.close();
});

describe("Platform DB row-level security enforcement (real Postgres policy)", () => {
  it("seeds land for both tenants when read as the RLS-bypassing superuser", async () => {
    // Sanity: without the app_role drop, the superuser sees everything. This is
    // the control — it confirms the data is really there, so a zero-row result
    // under app_role below is enforcement, not an empty table.
    const all = await db.query<{ id: string }>(
      'SELECT id FROM "Indicator" ORDER BY id'
    );
    expect(all.rows.map((r) => r.id)).toEqual(["ind_a", "ind_b"]);
  });

  it("a tenant-A session can SELECT only tenant-A rows", async () => {
    await asTenant(TENANT_A, async () => {
      const indicators = await db.query<{ id: string }>(
        'SELECT id FROM "Indicator" ORDER BY id'
      );
      expect(indicators.rows.map((r) => r.id)).toEqual(["ind_a"]);

      const dispositions = await db.query<{ id: string }>(
        'SELECT id FROM "Disposition" ORDER BY id'
      );
      expect(dispositions.rows.map((r) => r.id)).toEqual(["disp_a"]);
    });
  });

  it("a tenant-B session can SELECT only tenant-B rows", async () => {
    await asTenant(TENANT_B, async () => {
      const indicators = await db.query<{ id: string }>(
        'SELECT id FROM "Indicator" ORDER BY id'
      );
      expect(indicators.rows.map((r) => r.id)).toEqual(["ind_b"]);
    });
  });

  it("tenant-A cannot reach tenant-B's row even by asking for it by id", async () => {
    await asTenant(TENANT_A, async () => {
      const foreign = await db.query<{ id: string }>(
        'SELECT id FROM "Indicator" WHERE id = $1',
        ["ind_b"]
      );
      expect(foreign.rows).toEqual([]);
    });
  });

  it("an UNSET app.tenant_id returns ZERO rows — the strict policy fails closed", async () => {
    // This is the crux of shipping the strict migration. Under the BASE policy
    // an unset GUC would return ALL rows (fail open); the strict policy's
    // USING ("tenantId" = current_setting('app.tenant_id', true)) makes an unset
    // GUC (NULL) match nothing.
    await asTenant(null, async () => {
      const rows = await db.query<{ id: string }>('SELECT id FROM "Indicator"');
      expect(rows.rows).toEqual([]);
    });
  });

  it("an empty-string app.tenant_id also returns zero rows", async () => {
    await asTenant("", async () => {
      const rows = await db.query<{ id: string }>('SELECT id FROM "Indicator"');
      expect(rows.rows).toEqual([]);
    });
  });

  it("WITH CHECK blocks a tenant-A session from INSERTing a tenant-B row", async () => {
    await expect(
      asTenant(TENANT_A, async () => {
        await db.query(
          'INSERT INTO "Indicator" (id, "tenantId") VALUES ($1, $2)',
          ["ind_cross", TENANT_B]
        );
      })
    ).rejects.toThrow(/row-level security|policy/i);
  });

  it("a tenant-A session CAN INSERT its own row (WITH CHECK passes)", async () => {
    await asTenant(TENANT_A, async () => {
      await db.query(
        'INSERT INTO "Indicator" (id, "tenantId") VALUES ($1, $2)',
        ["ind_a2", TENANT_A]
      );
      const own = await db.query<{ id: string }>(
        'SELECT id FROM "Indicator" ORDER BY id'
      );
      // Sees its pre-existing row plus the one just inserted, nothing of B's.
      expect(own.rows.map((r) => r.id)).toEqual(["ind_a", "ind_a2"]);
    });
    // Rolled back by asTenant — the seed set is unchanged for later tests.
  });
});

// The startup guard (lib/db/rls-guard.ts) is what removes the silent dependency
// on the strict migration having run: withTenantContext refuses to serve unless
// FORCE ROW LEVEL SECURITY is present on the canary table. Here we prove the
// guard's canary actually discriminates base-only from strict against a real
// planner's pg_class — the exact signal the production guard reads.
// The exact query the production guard runs (lib/db/rls-guard.ts), run here
// against PGlite so the canary's SQL — the table flags AND the current-role
// bypass check — is exercised against a real catalog, not a hand-built row.
async function guardState(engine: PGlite): Promise<RlsGuardState | undefined> {
  const res = await engine.query<RlsGuardState>(
    `SELECT
       relrowsecurity,
       relforcerowsecurity,
       COALESCE(
         (SELECT rolsuper OR rolbypassrls FROM pg_roles WHERE rolname = current_user),
         false
       ) AS "roleBypassesRls"
     FROM pg_class
     WHERE relname = $1 AND relnamespace = 'public'::regnamespace`,
    [RLS_CANARY_TABLE]
  );
  return res.rows[0];
}

describe("Strict-RLS startup guard canary (base fails open, strict fails closed)", () => {
  it("throws when only the BASE migration ran — FORCE is absent, policy fails open", async () => {
    const engine = await PGlite.create();
    try {
      await engine.exec(
        `CREATE TABLE "${RLS_CANARY_TABLE}" (id TEXT PRIMARY KEY, "tenantId" TEXT);`
      );
      // Base migration touches all 17 tables; create the rest as stubs so the
      // DO block does not abort on a missing table.
      for (const table of RLS_TABLES) {
        if (table === RLS_CANARY_TABLE) continue;
        await engine.exec(
          `CREATE TABLE "${table}" (id TEXT PRIMARY KEY, "tenantId" TEXT);`
        );
      }
      await engine.exec(BASE_RLS_SQL);

      const state = await guardState(engine);
      expect(state?.relrowsecurity).toBe(true); // ENABLE ran
      expect(state?.relforcerowsecurity).toBe(false); // FORCE did NOT
      const verdict = inspectStrictRls(state);
      expect(verdict.ok).toBe(false);
      expect(verdict).toMatchObject({ severity: "fatal" });
      expect(!verdict.ok && verdict.message).toMatch(/FAILS OPEN|FORCE/i);
    } finally {
      await engine.close();
    }
  });

  it("FORCE present but a bypassing role => UNENFORCED (warn); a subject role => ok", async () => {
    const engine = await PGlite.create();
    try {
      for (const table of RLS_TABLES) {
        await engine.exec(
          `CREATE TABLE "${table}" (id TEXT PRIMARY KEY, "tenantId" TEXT);`
        );
      }
      await engine.exec(`CREATE TABLE "Tenant" (id TEXT PRIMARY KEY, name TEXT);`);
      await engine.exec(BASE_RLS_SQL);
      await engine.exec(STRICT_RLS_SQL);

      // Read the guard state as the DEFAULT user — which in PGlite is the
      // superuser 'postgres'. FORCE is present, but the role BYPASSES RLS, so
      // the policy is decorative. The guard classifies this UNENFORCED (not
      // fatal): app-layer filters still isolate, so runtime warns rather than
      // refusing. This is exactly our live dev state (intellescope_admin has
      // BYPASSRLS while FORCE is applied).
      const asSuperuser = await guardState(engine);
      expect(asSuperuser?.relforcerowsecurity).toBe(true);
      expect(asSuperuser?.roleBypassesRls).toBe(true);
      const bypassVerdict = inspectStrictRls(asSuperuser);
      expect(bypassVerdict).toMatchObject({ ok: false, severity: "unenforced" });
      expect(!bypassVerdict.ok && bypassVerdict.message).toMatch(/bypass/i);

      // Now read it as a NOSUPERUSER role that is subject to RLS. FORCE present
      // AND role subject → the guard is fully satisfied. This is the healthy
      // prod shape (the target state after ALTER ROLE ... NOBYPASSRLS).
      await engine.exec("CREATE ROLE app_role NOSUPERUSER");
      await engine.exec("GRANT USAGE ON SCHEMA public TO app_role");
      await engine.exec(
        "GRANT SELECT ON ALL TABLES IN SCHEMA public TO app_role"
      );
      await engine.exec("GRANT SELECT ON pg_roles TO app_role");
      await engine.exec("BEGIN");
      await engine.exec("SET LOCAL ROLE app_role");
      const asSubject = await guardState(engine);
      await engine.exec("ROLLBACK");
      expect(asSubject?.relforcerowsecurity).toBe(true);
      expect(asSubject?.roleBypassesRls).toBe(false);
      expect(inspectStrictRls(asSubject)).toEqual({ ok: true });
    } finally {
      await engine.close();
    }
  });

  it("classifies a missing canary table as fatal", () => {
    expect(inspectStrictRls(undefined)).toMatchObject({
      ok: false,
      severity: "fatal",
    });
    const v = inspectStrictRls(undefined);
    expect(!v.ok && v.message).toMatch(/not found/i);
  });

  it("classifies RLS-disabled as fatal", () => {
    const v = inspectStrictRls({
      relrowsecurity: false,
      relforcerowsecurity: false,
      roleBypassesRls: false,
    });
    expect(v).toMatchObject({ ok: false, severity: "fatal" });
    expect(!v.ok && v.message).toMatch(/disabled/i);
  });

  it("is ok only when strict, forced, AND the role is subject to RLS", () => {
    expect(
      inspectStrictRls({
        relrowsecurity: true,
        relforcerowsecurity: true,
        roleBypassesRls: false,
      })
    ).toEqual({ ok: true });
  });
});
