#!/usr/bin/env node
/**
 * Start `next dev` with the shared dev database (.env.dev.local).
 * Local overrides from `.env.local` (NEXTAUTH_URL, vendor keys).
 * Set LOCAL_DATABASE_MODE=docker for offline Docker Postgres.
 */
import { spawn } from "node:child_process";
import { resolveLocalDevEnv } from "./resolve-local-dev-env.mjs";

const PORT = 3001;

function failRouting(errors) {
  console.error("\nLocal dev database routing check failed:\n");
  for (const error of errors) {
    console.error(`  • ${error}`);
  }
  console.error("\nRun: npm run db:env:sync   # remove stray DATABASE_URL from .env.local / .dev.vars");
  console.error("Fix: keep DATABASE_URL only in .env.dev.local\n");
  process.exit(1);
}

async function main() {
  const cleanCache = process.argv.includes("--clean");
  const { env, databaseUrl, databaseHost, source, routingErrors } =
    await resolveLocalDevEnv();

  if (routingErrors.length > 0) {
    failRouting(routingErrors);
  }

  const shellDatabaseUrl = process.env.DATABASE_URL?.trim();

  console.log(`local dev database: ${source} (${databaseHost ?? "unknown"})`);

  if (shellDatabaseUrl && shellDatabaseUrl !== databaseUrl) {
    console.warn(
      `⚠  Ignoring shell DATABASE_URL — locked to ${databaseHost ?? "configured"} from .env.dev.local`
    );
  }

  if (source === "dev") {
    console.log("tip: if login fails after a network change, run: npm run db:firewall:dev");
  }

  if (cleanCache) {
    await new Promise((resolve, reject) => {
      const child = spawn("node", ["scripts/clean-dev-cache.mjs"], {
        stdio: "inherit",
        shell: false,
      });
      child.on("error", reject);
      child.on("exit", (code) =>
        code === 0 ? resolve() : reject(new Error(`clean-dev-cache exited ${code}`))
      );
    });
  }

  const child = spawn("npx", ["next", "dev", "-p", String(PORT)], {
    stdio: "inherit",
    env: {
      ...process.env,
      ...env,
      DATABASE_URL: databaseUrl,
      NEXTAUTH_URL: env.NEXTAUTH_URL || `http://localhost:${PORT}`,
      INTELLESCOPE_ENV: "development",
      LOCAL_DEV_DATABASE_LOCKED: "1",
    },
  });

  child.on("exit", (code) => process.exit(code ?? 0));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
