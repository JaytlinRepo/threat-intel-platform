/**
 * Reset production Postgres to a clean platform-only state.
 * Usage: npm run db:reset:production
 */
import {
  PLATFORM_ADMIN_DEMO_USER,
  PLATFORM_ADMIN_EMAIL,
  TENANT_THREATGRID_INTERNAL,
} from "../lib/seed-platform-admin";
import { createEmptyTenantData } from "../lib/tenant-bootstrap";
import {
  ensureTenant,
  replaceTenantCore,
  seedTenantUsers,
} from "../lib/persistence/repositories/tenant";
import { withTenantContext } from "../lib/db/tenant-context";
import { TENANT_ACME, TENANT_GLOBEX } from "../lib/tenants/registry";
import { prisma } from "../lib/db/client";

const DEMO_TENANT_IDS = [TENANT_ACME.id, TENANT_GLOBEX.id];

async function main() {
  if (!process.env.DATABASE_URL?.trim()) {
    console.error("DATABASE_URL is required");
    process.exit(1);
  }

  const { assertProductionConfirmed } = await import("./production-guards.mjs");
  try {
    assertProductionConfirmed({
      action: "db:reset:production",
      databaseUrl: process.env.DATABASE_URL,
    });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "PRODUCTION_CONFIRM_REQUIRED") {
      process.exit(2);
    }
    throw error;
  }

  console.log("Removing demo customer tenants...");
  for (const tenantId of DEMO_TENANT_IDS) {
    const deleted = await prisma.tenant.deleteMany({ where: { id: tenantId } });
    console.log(deleted.count > 0 ? `  deleted ${tenantId}` : `  ${tenantId} not present`);
  }

  const meta = TENANT_THREATGRID_INTERNAL;
  const operator = { ...PLATFORM_ADMIN_DEMO_USER, email: PLATFORM_ADMIN_EMAIL };

  console.log("\nProvisioning platform internal tenant (empty)...");
  await withTenantContext(meta.id, async () => {
    await ensureTenant(meta);
    await seedTenantUsers(meta.id, [operator]);
    const bundle = createEmptyTenantData();
    await replaceTenantCore(meta.id, {
      ...bundle,
      sources: bundle.sources.map((s) => ({ ...s, id: `${meta.id}__${s.id}` })),
    });
  });

  const tenants = await prisma.tenant.findMany({
    select: {
      id: true,
      name: true,
      _count: { select: { indicators: true, users: true, cases: true } },
    },
    orderBy: { name: "asc" },
  });

  console.log("\n── Remaining tenants ──");
  for (const tenant of tenants) {
    const c = tenant._count;
    console.log(
      `  ${tenant.name}: ${c.users} users, ${c.indicators} indicators, ${c.cases} cases`
    );
  }

  console.log("\nPlatform operator (Entra email must match):");
  console.log(`  ${operator.email}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
