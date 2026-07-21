import { createEmptyTenantData } from "../lib/tenant-bootstrap";
import { createDemoTenantData } from "../lib/tenant-demo";
import { globexSeedUsers } from "../lib/seed-globex";
import { seedUsers } from "../lib/seed";
import {
  ensureTenant,
  replaceTenantCore,
  seedTenantUsers,
} from "../lib/persistence/repositories/tenant";
import { withTenantContext } from "../lib/db/tenant-context";
import { seedTagGlossaryFromLibrary } from "../lib/tag-glossary/seed";
import { PLATFORM_TENANTS } from "../lib/tenants/registry";

async function seedTenant(
  meta: (typeof PLATFORM_TENANTS)[number],
  mode: "empty" | "demo",
  users: typeof seedUsers
) {
  let bundle = mode === "demo" ? createDemoTenantData() : createEmptyTenantData();
  if (meta.id !== PLATFORM_TENANTS[0]!.id) {
    bundle = {
      ...bundle,
      sources: bundle.sources.map((s) => ({ ...s, id: `${meta.id}__${s.id}` })),
    };
  }
  await ensureTenant(meta);
  await withTenantContext(meta.id, async () => {
    await seedTenantUsers(meta.id, users);
    await replaceTenantCore(meta.id, bundle);
  });
  console.log(
    `Seeded ${meta.id} (${mode}): ${bundle.indicators.length} indicators, ${users.length} users`
  );
}

async function main() {
  const demo = process.env.NEXT_PUBLIC_DEMO_DATA === "1";
  const mode = demo ? "demo" : "empty";

  const glossaryCount = await seedTagGlossaryFromLibrary();
  console.log(`Seeded TagGlossary: ${glossaryCount} entries`);

  await seedTenant(PLATFORM_TENANTS[0]!, mode, seedUsers);
  await seedTenant(PLATFORM_TENANTS[1]!, "empty", globexSeedUsers);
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
