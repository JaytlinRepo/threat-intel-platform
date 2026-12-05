/**
 * Grant or revoke User.canPublishBlog (public News Blog tab).
 *
 * Usage:
 *   set -a && . ./.env.local && set +a && \
 *     npx tsx scripts/set-user-blogger.ts user@example.com on
 *   npx tsx scripts/set-user-blogger.ts user@example.com off
 *
 * Tenant Admin does not imply write. This flag is independent of Role.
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
    console.error("Usage: set-user-blogger.ts <email> <on|off>");
    process.exit(1);
  }

  const enabled = mode === "on";
  const found = await withAuthEmailContext(email, () =>
    prisma.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" } },
      select: {
        id: true,
        email: true,
        tenantId: true,
        fullName: true,
        role: true,
        canPublishBlog: true,
      },
    })
  );

  if (!found) {
    console.error(`No user found for ${email}`);
    process.exit(1);
  }

  await withTenantContext(found.tenantId, () =>
    prisma.user.update({
      where: { id: found.id },
      data: { canPublishBlog: enabled },
    })
  );

  console.log(
    `${enabled ? "Granted" : "Revoked"} canPublishBlog for ${found.fullName} <${found.email}> (${found.id}, role=${found.role}).`
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
