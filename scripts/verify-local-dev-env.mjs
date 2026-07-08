#!/usr/bin/env node
/**
 * Enforce local dev database routing before starting Next.js.
 * Fails fast when .env.local / .dev.vars drift from .env.dev.local.
 */
import { access } from "node:fs/promises";
import { resolveLocalDevEnv } from "./resolve-local-dev-env.mjs";

async function fileExists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  const { databaseUrl, databaseHost, source, routingErrors } = await resolveLocalDevEnv();

  if (routingErrors.length > 0) {
    console.error("Local dev database routing check failed:\n");
    for (const error of routingErrors) {
      console.error(`  • ${error}`);
    }
    console.error("\nFix:");
    console.error("  1. Keep DATABASE_URL only in .env.dev.local (dev) or .env.production.local (prod).");
    console.error("  2. Remove DATABASE_URL from .env.local and .dev.vars.");
    console.error("  3. Offline Docker only: LOCAL_DATABASE_MODE=docker npm run dev:fast");
    process.exit(1);
  }

  if (!(await fileExists(".env.dev.local")) && source !== "docker") {
    console.error("Missing .env.dev.local — copy env/dev.env.example and fill DATABASE_URL.");
    process.exit(1);
  }

  console.log(`verify:dev-env ok — ${source} (${databaseHost})`);
  if (source === "dev") {
    console.log(`  DATABASE_URL locked to ${databaseHost} via .env.dev.local`);
  } else {
    console.log(`  DATABASE_URL=${databaseUrl}`);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
