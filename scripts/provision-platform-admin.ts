/**
 * Provision ThreatGrid platform admin user + internal tenant in Postgres.
 * Usage: npm run ops:provision-platform-admin
 */
import {
  PLATFORM_ADMIN_DEMO_USER,
  PLATFORM_ADMIN_EMAIL,
  TENANT_THREATGRID_INTERNAL,
} from "@/lib/seed-platform-admin";
import { withTenantContext } from "@/lib/db/tenant-context";
import { createEmptyTenantData } from "@/lib/tenant-bootstrap";
import {
  ensureTenant,
  replaceTenantCore,
  seedTenantUsers,
} from "@/lib/persistence/repositories/tenant";
import { prisma } from "@/lib/db/client";

async function main() {
  if (!process.env.DATABASE_URL?.trim()) {
    console.error("DATABASE_URL is required");
    process.exit(1);
  }

  const meta = TENANT_THREATGRID_INTERNAL;
  const user = { ...PLATFORM_ADMIN_DEMO_USER, email: PLATFORM_ADMIN_EMAIL };

  await withTenantContext(meta.id, async () => {
    await ensureTenant(meta);
    await seedTenantUsers(meta.id, [user]);
    const bundle = createEmptyTenantData();
    await replaceTenantCore(meta.id, {
      ...bundle,
      sources: bundle.sources.map((s) => ({ ...s, id: `${meta.id}__${s.id}` })),
    });
  });

  console.log("ThreatGrid platform admin provisioned.");
  console.log("");
  console.log(`  Tenant:     ${meta.id}`);
  console.log(`  User ID:    ${user.id}`);
  console.log(`  Email:      ${user.email}`);
  console.log("");
  console.log("Set in .env.local / Worker secrets:");
  console.log(`  PLATFORM_OPERATOR_EMAILS=${user.email}`);
  console.log("  PLATFORM_OPERATOR_ALLOW_DEMO=1");
  console.log("  OPS_CONSOLE_ENABLED=1");
  console.log("  CUSTOMER_ENROLLMENT_UI=1");
  console.log("");
  console.log("Sign in at /login → ThreatGrid admin, then open /ops/customers");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
