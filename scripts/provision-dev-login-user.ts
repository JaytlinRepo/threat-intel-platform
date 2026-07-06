/**
 * Mirror a prod Lookup login on the dev database for local sign-in.
 * Usage: DATABASE_URL="$(grep '^DATABASE_URL=' .env.dev.local | cut -d= -f2-)" npx tsx scripts/provision-dev-login-user.ts
 */
import { PrismaClient } from "@prisma/client";
import { enrollCustomer } from "../lib/ops/customer-enrollment";
import { markTenantIdeAccount } from "../lib/auth/email-verification";
import { setUserPassword } from "../lib/auth/password-repository";
import { withAuthEmailContext, withTenantContext } from "../lib/db/tenant-context";
import { getDb } from "../lib/db/transaction-context";

const EMAIL = "jaytaskew@gmail.com";
const PASSWORD = "TempPass2026!";
const FULL_NAME = "jaytlin";

async function main() {
  const prisma = new PrismaClient();
  try {
    await prisma.$queryRaw`SELECT 1 as ok`;
    console.log("dev db: connected");

    const existing = await withAuthEmailContext(EMAIL, async () => {
      const rows = await getDb().user.findMany({
        where: { email: { equals: EMAIL, mode: "insensitive" } },
        select: { id: true, tenantId: true, email: true, fullName: true, role: true },
      });
      return rows.length === 1 ? rows[0]! : rows.length > 1 ? "duplicate" : null;
    });

    if (existing === "duplicate") {
      throw new Error(`Multiple dev users share ${EMAIL}; resolve manually before re-running.`);
    }

    if (existing) {
      await setUserPassword(existing.tenantId, existing.id, PASSWORD);
      await withTenantContext(existing.tenantId, async () => {
        await getDb().user.update({
          where: { id: existing.id },
          data: { emailVerifiedAt: new Date(), role: "admin" },
        });
      });
      await markTenantIdeAccount(existing.tenantId, "max");
      console.log("updated existing dev user:", {
        id: existing.id,
        tenantId: existing.tenantId,
        email: existing.email,
      });
      return;
    }

    const enrolled = await enrollCustomer({
      companyName: "jaytlin's workspace",
      slug: "jaytaskew_dev",
      region: "East US 2",
      adminFullName: FULL_NAME,
      adminEmail: EMAIL,
      seedMode: "empty",
      adminPassword: PASSWORD,
    });

    await markTenantIdeAccount(enrolled.tenantId, "max");

    await withTenantContext(enrolled.tenantId, async () => {
      await getDb().user.update({
        where: { id: enrolled.adminUserId },
        data: { emailVerifiedAt: new Date(), role: "admin" },
      });
    });

    console.log("created dev Lookup user:", {
      tenantId: enrolled.tenantId,
      userId: enrolled.adminUserId,
      email: enrolled.adminEmail,
    });
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("provision failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
