/**
 * Grant or revoke User.canAccessDemoLogin (enterprise demo on prod).
 *
 * Usage:
 *   set -a && . ./.env.production.local && set +a && \
 *     npx tsx scripts/set-user-demo-access.ts user@example.com on
 *   npx tsx scripts/set-user-demo-access.ts user@example.com off
 *
 * Also set DEMO_LOGIN_USER_FLAGS=1 on the deployment (keep DEMO_LOGIN_ENABLED=0).
 */
import { prisma } from "../lib/db/client";
import { withAuthEmailContext, withTenantContext } from "../lib/db/tenant-context";

async function main() {
  if (!process.env.DATABASE_URL?.trim()) {
    console.error("DATABASE_URL is required");
    process.exit(1);
  }

  const email = process.argv[2]?.trim().toLowerCase();
  const mode = process.argv[3]?.trim().toLowerCase();
  if (!email || (mode !== "on" && mode !== "off")) {
    console.error("Usage: set-user-demo-access.ts <email> <on|off>");
    process.exit(1);
  }

  const enabled = mode === "on";
  const found = await withAuthEmailContext(email, () =>
    prisma.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" } },
      select: { id: true, email: true, tenantId: true, fullName: true, canAccessDemoLogin: true },
    })
  );

  if (!found) {
    console.error(`No user found for ${email}`);
    process.exit(1);
  }

  await withTenantContext(found.tenantId, () =>
    prisma.user.update({
      where: { id: found.id },
      data: { canAccessDemoLogin: enabled },
    })
  );

  console.log(
    `${enabled ? "Granted" : "Revoked"} canAccessDemoLogin for ${found.fullName} <${found.email}> (${found.id}).`
  );
  if (enabled) {
    console.log("Ensure DEMO_LOGIN_USER_FLAGS=1 and DEMO_LOGIN_ENABLED=0 on the app.");
    console.log("Then sign in as this user → avatar → Demo persona / Open enterprise demo.");
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
