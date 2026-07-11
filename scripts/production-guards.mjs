#!/usr/bin/env node
/**
 * Production safety guards — refuse accidental live DB / deploy / Stripe live ops.
 *
 * Confirmation token (exact):
 *   CONFIRM_PRODUCTION=I_UNDERSTAND
 *
 * Optional Stripe-specific (also accepts CONFIRM_PRODUCTION):
 *   CONFIRM_STRIPE_LIVE=I_UNDERSTAND
 *
 * Usage:
 *   node scripts/production-guards.mjs assert-db
 *   node scripts/production-guards.mjs assert-env-file .env.company.production.local
 *   node scripts/production-guards.mjs assert-deploy
 *   node scripts/production-guards.mjs assert-stripe-live
 *   node scripts/production-guards.mjs is-prod-db   # exit 0 if prod URL
 */
import { basename } from "node:path";

export const CONFIRM_PRODUCTION_VALUE = "I_UNDERSTAND";

export const PERSONAL_PROD_POSTGRES_SERVER = "intellescope-pg-platform";
export const COMPANY_PROD_POSTGRES_SERVER = "intellescope-pg-io-platform";

export const PRODUCTION_POSTGRES_SERVERS = [
  PERSONAL_PROD_POSTGRES_SERVER,
  COMPANY_PROD_POSTGRES_SERVER,
];

export const PRODUCTION_ENV_FILE_NAMES = new Set([
  ".env.production.local",
  ".env.company.production.local",
]);

export function databaseHost(url) {
  if (!url?.trim()) return null;
  try {
    return new URL(url.trim().replace(/^postgresql:/i, "http:")).hostname;
  } catch {
    return null;
  }
}

export function isProductionDatabaseUrl(url) {
  const host = databaseHost(url);
  if (!host) return false;
  return PRODUCTION_POSTGRES_SERVERS.some(
    (server) =>
      host === `${server}.postgres.database.azure.com` || host.startsWith(`${server}.`)
  );
}

export function isProductionEnvFilePath(filePath) {
  if (!filePath) return false;
  return PRODUCTION_ENV_FILE_NAMES.has(basename(filePath));
}

export function isProductionIntelEnv(env = process.env) {
  return (env.INTELLESCOPE_ENV || "").trim().toLowerCase() === "production";
}

export function isLiveStripeMode(env = process.env) {
  const mode = (env.STRIPE_MODE || "").trim().toLowerCase();
  if (mode === "live") return true;
  if (mode === "test") return false;
  return isProductionIntelEnv(env);
}

export function hasProductionConfirm(env = process.env) {
  return (env.CONFIRM_PRODUCTION || "").trim() === CONFIRM_PRODUCTION_VALUE;
}

export function hasStripeLiveConfirm(env = process.env) {
  return (
    (env.CONFIRM_STRIPE_LIVE || "").trim() === CONFIRM_PRODUCTION_VALUE ||
    hasProductionConfirm(env)
  );
}

/**
 * Reasons this operation targets production (empty = not production).
 */
export function productionTargetReasons(input = {}) {
  const env = input.env || process.env;
  const reasons = [];
  const databaseUrl = input.databaseUrl ?? env.DATABASE_URL;
  const envFile = input.envFile;

  if (isProductionDatabaseUrl(databaseUrl)) {
    reasons.push(`DATABASE_URL host is production (${databaseHost(databaseUrl)})`);
  }
  if (isProductionIntelEnv(env)) {
    reasons.push("INTELLESCOPE_ENV=production");
  }
  if (envFile && isProductionEnvFilePath(envFile)) {
    reasons.push(`env file is ${basename(envFile)}`);
  }
  if (input.deployEnvName === "production" || input.deployEnvName === "prod") {
    reasons.push(`DEPLOY_ENV=${input.deployEnvName}`);
  }
  if (input.requireLiveStripe && isLiveStripeMode(env)) {
    const secret =
      env.STRIPE_SECRET_KEY_LIVE || env.STRIPE_SECRET_KEY || "";
    if (secret.startsWith("sk_live_") || isLiveStripeMode(env)) {
      reasons.push("Stripe live mode / sk_live_ credentials");
    }
  }

  return reasons;
}

export function formatProductionBlockMessage(action, reasons) {
  return [
    `Refusing ${action} against production without confirmation.`,
    ...reasons.map((reason) => `  • ${reason}`),
    "",
    `Re-run with: CONFIRM_PRODUCTION=${CONFIRM_PRODUCTION_VALUE}`,
    "Example:",
    `  CONFIRM_PRODUCTION=${CONFIRM_PRODUCTION_VALUE} ${action.includes("stripe") ? "CONFIRM_STRIPE_LIVE=" + CONFIRM_PRODUCTION_VALUE + " " : ""}${action}`,
  ].join("\n");
}

export function assertProductionConfirmed(options) {
  const {
    action,
    reasons = productionTargetReasons(options),
    stripeLive = false,
  } = options;

  if (reasons.length === 0) return { blocked: false, reasons };

  // Confirmation always comes from the real process environment so callers can
  // pass a synthetic `env` for reason detection without wiping the token.
  const confirmed = stripeLive
    ? hasStripeLiveConfirm(process.env)
    : hasProductionConfirm(process.env);

  if (confirmed) {
    console.warn(`⚠  Production confirmed for: ${action}`);
    for (const reason of reasons) console.warn(`   • ${reason}`);
    return { blocked: false, reasons, confirmed: true };
  }

  console.error(formatProductionBlockMessage(action, reasons));
  const error = new Error(`Production confirmation required for ${action}`);
  error.code = "PRODUCTION_CONFIRM_REQUIRED";
  throw error;
}

function runCli(argv) {
  const command = argv[2];
  try {
    switch (command) {
      case "assert-db": {
        assertProductionConfirmed({
          action: "database write (migrate / seed / reset)",
          databaseUrl: process.env.DATABASE_URL,
        });
        break;
      }
      case "assert-env-file": {
        const envFile = argv[3];
        if (!envFile) {
          console.error("Usage: node scripts/production-guards.mjs assert-env-file <path>");
          process.exit(1);
        }
        assertProductionConfirmed({
          action: `loading ${basename(envFile)}`,
          envFile,
        });
        break;
      }
      case "assert-deploy": {
        assertProductionConfirmed({
          action: "azure production deploy",
          deployEnvName: process.env.DEPLOY_ENV_NAME || process.env.DEPLOY_ENV,
          envFile: process.env.ENV_FILE,
          databaseUrl: process.env.DATABASE_URL,
        });
        break;
      }
      case "assert-stripe-live": {
        assertProductionConfirmed({
          action: "Stripe live API operation",
          requireLiveStripe: true,
          stripeLive: true,
        });
        break;
      }
      case "is-prod-db": {
        process.exit(isProductionDatabaseUrl(process.env.DATABASE_URL) ? 0 : 1);
        break;
      }
      default:
        console.error(
          "Usage: node scripts/production-guards.mjs <assert-db|assert-env-file|assert-deploy|assert-stripe-live|is-prod-db>"
        );
        process.exit(1);
    }
  } catch (error) {
    if (error && error.code === "PRODUCTION_CONFIRM_REQUIRED") {
      process.exit(2);
    }
    throw error;
  }
}

const isMain =
  Boolean(process.argv[1]) &&
  (process.argv[1].endsWith("production-guards.mjs") ||
    process.argv[1].includes("production-guards"));

if (isMain) {
  runCli(process.argv);
}
