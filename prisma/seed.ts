import { resolveInitialTenantData } from "../lib/tenant-bootstrap";
import { ensureTenant, replaceTenantCore, seedTenantUsers } from "../lib/persistence/repositories/tenant";
import { defaultTenantId } from "../lib/persistence/config";

async function main() {
  const demo = process.env.NEXT_PUBLIC_DEMO_DATA === "1";
  const bundle = resolveInitialTenantData();
  const tenantId = defaultTenantId();

  await ensureTenant();
  await seedTenantUsers(tenantId, bundle.users);
  await replaceTenantCore(tenantId, bundle);

  console.log(
    `Seeded tenant ${tenantId} (${demo ? "demo" : "empty"}): ` +
      `${bundle.indicators.length} indicators, ${bundle.evidence.length} evidence`
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    const { prisma } = await import("@/lib/db/client");
    await prisma.$disconnect();
  });
