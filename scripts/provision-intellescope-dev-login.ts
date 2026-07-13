/**
 * Provision local Lookup login for dev@intellescope.io on the active DATABASE_URL.
 * Usage:
 *   set -a && eval "$(node scripts/load-env-file.mjs .env.dev.local)" && set +a && \
 *     npx tsx scripts/provision-intellescope-dev-login.ts
 */
import { enrollCustomer } from "../lib/ops/customer-enrollment";
import { markTenantIdeAccount } from "../lib/auth/email-verification";
import { setUserPassword } from "../lib/auth/password-repository";
import { withAuthEmailContext, withTenantContext } from "../lib/db/tenant-context";
import { getDb } from "../lib/db/transaction-context";
import { generateTemporaryPassword } from "../lib/auth/temporary-password";
import { prisma } from "../lib/db/client";

const EMAIL = "dev@intellescope.io";
const FULL_NAME = "Intellescope Dev";
const SLUG = "intellescope_dev_local";

async function main() {
  if (!process.env.DATABASE_URL?.trim()) {
    throw new Error("DATABASE_URL is required");
  }

  const password =
    process.argv[2]?.trim() || generateTemporaryPassword();

  await prisma.$queryRaw`SELECT 1 as ok`;
  console.log("dev db: connected");

  const existing = await withAuthEmailContext(EMAIL, async () => {
    const rows = await getDb().user.findMany({
      where: { email: { equals: EMAIL, mode: "insensitive" } },
      select: { id: true, tenantId: true, email: true },
    });
    if (rows.length > 1) {
      throw new Error(`Multiple users share ${EMAIL}; resolve manually.`);
    }
    return rows[0] ?? null;
  });

  if (existing) {
    await setUserPassword(existing.tenantId, existing.id, password);
    await withTenantContext(existing.tenantId, async () => {
      await getDb().user.update({
        where: { id: existing.id },
        data: {
          emailVerifiedAt: new Date(),
          role: "admin",
          fullName: FULL_NAME,
        },
      });
    });
    await markTenantIdeAccount(existing.tenantId, "max");
    console.log("updated existing user:", {
      id: existing.id,
      tenantId: existing.tenantId,
      email: EMAIL,
    });
  } else {
    const enrolled = await enrollCustomer({
      companyName: "Intellescope Dev workspace",
      slug: SLUG,
      region: "East US 2",
      adminFullName: FULL_NAME,
      adminEmail: EMAIL,
      seedMode: "empty",
      adminPassword: password,
    });
    await markTenantIdeAccount(enrolled.tenantId, "max");
    await withTenantContext(enrolled.tenantId, async () => {
      await getDb().user.update({
        where: { id: enrolled.adminUserId },
        data: { emailVerifiedAt: new Date(), role: "admin" },
      });
    });
    console.log("created Lookup user:", {
      tenantId: enrolled.tenantId,
      userId: enrolled.adminUserId,
      email: EMAIL,
    });
  }

  console.log("");
  console.log("Sign in at http://localhost:3001/login with:");
  console.log(`  email:    ${EMAIL}`);
  console.log(`  password: ${password}`);
}

main()
  .catch((error) => {
    console.error("provision failed:", error instanceof Error ? error.message : error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
