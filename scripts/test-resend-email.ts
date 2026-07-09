/**
 * Smoke-test Resend using env from .env.dev.local or .env.production.local.
 *
 *   DEPLOY_ENV=dev  npx tsx scripts/test-resend-email.ts [recipient@email.com]
 *   DEPLOY_ENV=production npx tsx scripts/test-resend-email.ts [recipient@email.com]
 */
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseEnvFile } from "./resolve-local-dev-env.mjs";
import { sendVerificationEmailMessage } from "@/lib/email/transactional";

async function loadDeployEnv(): Promise<Record<string, string>> {
  const deployEnv = process.env.DEPLOY_ENV ?? "dev";
  const file =
    deployEnv === "production" || deployEnv === "prod"
      ? ".env.production.local"
      : ".env.dev.local";
  try {
    const text = await readFile(resolve(process.cwd(), file), "utf8");
    return parseEnvFile(text);
  } catch {
    throw new Error(`Missing ${file} — copy from env/${deployEnv === "dev" ? "dev" : "production"}.env.example`);
  }
}

async function main() {
  const fileEnv = await loadDeployEnv();
  for (const [key, value] of Object.entries(fileEnv)) {
    if (!process.env[key]) process.env[key] = value;
  }

  const recipient =
    process.argv[2]?.trim() ||
    process.env.EMAIL_TEST_TO?.trim() ||
    process.env.PLATFORM_OPERATOR_EMAILS?.split(",")[0]?.trim();

  if (!recipient) {
    console.error("Usage: npx tsx scripts/test-resend-email.ts recipient@example.com");
    process.exit(1);
  }

  const domain = process.env.NEXT_PUBLIC_BRAND_DOMAIN ?? "intellescope.io";
  console.log(`Testing Resend (${domain}) → ${recipient}`);

  const result = await sendVerificationEmailMessage({
    email: recipient,
    fullName: "Email smoke test",
    verifyUrl: `https://${domain}/lookup/verify-email?token=smoke-test`,
    expiresHours: 1,
  });

  const summary = {
    delivered: result.delivered,
    devLogged: result.devLogged,
    statuses: result.results.map((r) => r.status),
    providerId: result.results.find((r) => r.providerId)?.providerId,
    error: result.results.find((r) => r.error)?.error,
  };

  console.log(JSON.stringify(summary, null, 2));

  if (!result.delivered && !result.devLogged) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
