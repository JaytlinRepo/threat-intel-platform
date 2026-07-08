#!/usr/bin/env node
/**
 * Light local dev: shared Azure dev database by default.
 * Set LOCAL_DATABASE_MODE=docker for offline Docker Postgres.
 *
 * Usage: npm run dev:local
 */
import { spawn } from "node:child_process";
import { createConnection } from "node:net";
import { resolveLocalDevEnv, isAzureHost } from "./resolve-local-dev-env.mjs";

const LOCAL_DATABASE_URL = "postgresql://postgres:dev@localhost:5432/threat_intel";
const PORT = 3001;

function portOpen(host, port, timeoutMs = 1500) {
  return new Promise((resolve) => {
    const socket = createConnection({ host, port });
    const done = (ok) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.on("connect", () => done(true));
    socket.on("timeout", () => done(false));
    socket.on("error", () => done(false));
  });
}

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: "inherit", shell: false });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} exited with code ${code}`));
    });
  });
}

async function ensureLocalPostgres() {
  if (await portOpen("127.0.0.1", 5432)) {
    console.log("local postgres: reachable on localhost:5432");
    return;
  }
  console.log("local postgres: starting docker compose…");
  await run("docker", ["compose", "up", "-d"]);
  for (let attempt = 0; attempt < 30; attempt += 1) {
    if (await portOpen("127.0.0.1", 5432)) {
      console.log("local postgres: ready");
      return;
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error("Postgres did not become ready on localhost:5432");
}

async function main() {
  const { env, databaseUrl, databaseHost, source, routingErrors } = await resolveLocalDevEnv();

  if (routingErrors.length > 0) {
    console.error("\nLocal dev database routing check failed:\n");
    for (const error of routingErrors) {
      console.error(`  • ${error}`);
    }
    console.error("\nRun: npm run db:env:sync\n");
    process.exit(1);
  }

  console.log(`local dev database: ${source} (${databaseHost ?? "unknown"})`);

  if (source === "docker") {
    await ensureLocalPostgres();
    if (databaseUrl !== LOCAL_DATABASE_URL) {
      console.log("tip: standard local URL is", LOCAL_DATABASE_URL);
    }
  } else if (isAzureHost(databaseHost)) {
    console.log("tip: if queries fail, run npm run db:firewall:dev to allowlist this machine's IP");
  }

  if (env.IDE_BRIEF_DETERMINISTIC_ONLY !== "1" && env.AZURE_OPENAI_API_KEY) {
    console.log("");
    console.log("tip: set IDE_BRIEF_DETERMINISTIC_ONLY=1 in .env.local to skip ~45s LLM briefs locally.");
    console.log("");
  }

  console.log("Light local dev — run only this process (close Prisma Studio / SQLTools / extra Docker).");
  console.log("Open http://localhost:" + PORT);
  console.log("");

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
