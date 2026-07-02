/**
 * Set (or reset) a user's local sign-in password by email.
 * Usage:
 *   set -a && . ./.env.production.local && set +a && \
 *     npx tsx scripts/set-user-password.ts user@example.com 'NewPassw0rd!'
 * Omit the password to auto-generate a temporary one (printed once).
 */
import { getUserWithPasswordByEmail, setUserPassword } from "../lib/auth/password-repository";
import { passwordStrengthError } from "../lib/auth/password";
import { generateTemporaryPassword } from "../lib/auth/temporary-password";
import { prisma } from "../lib/db/client";

async function main() {
  if (!process.env.DATABASE_URL?.trim()) {
    console.error("DATABASE_URL is required");
    process.exit(1);
  }

  const email = process.argv[2]?.trim();
  if (!email) {
    console.error("Usage: set-user-password.ts <email> [password]");
    process.exit(1);
  }

  const provided = process.argv[3]?.trim();
  const password = provided || generateTemporaryPassword();

  const strengthError = passwordStrengthError(password);
  if (strengthError) {
    console.error(strengthError);
    process.exit(1);
  }

  const found = await getUserWithPasswordByEmail(email);
  if (!found?.user.tenantId) {
    console.error(`No user found for ${email}. Provision the user first.`);
    process.exit(1);
  }

  await setUserPassword(found.user.tenantId, found.user.id, password);

  console.log(`Password set for ${found.user.email} (${found.user.tenantId}).`);
  if (!provided) {
    console.log(`Temporary password (store securely, change on first login):`);
    console.log(`  ${password}`);
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
