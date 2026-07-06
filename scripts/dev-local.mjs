#!/usr/bin/env node
/**
 * Light local dev: Docker Postgres on localhost, no .next wipe, env sanity checks.
 *
 * Usage: npm run dev:local
 */
import { readFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { createConnection } from "node:net";

const LOCAL_DATABASE_URL = "postgresql://postgres:dev@localhost:5432/threat_intel";
const PORT = 3001;

function parseEnvFile(text) {
  const values = {};
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }
  return values;
}

function databaseHost(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
}

function isAzureHost(host) {
  return Boolean(host?.includes("postgres.database.azure.com"));
}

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

function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: "inherit", shell: false, ...options });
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
  let env = {};
  try {
    env = parseEnvFile(await readFile(".env.local", "utf8"));
  } catch {
    console.warn(".env.local not found — copy env/local.env.example → .env.local");
  }

  const databaseUrl = env.DATABASE_URL?.trim() || LOCAL_DATABASE_URL;
  const host = databaseHost(databaseUrl);

  if (isAzureHost(host)) {
    console.warn("");
    console.warn("⚠  DATABASE_URL points at Azure Postgres (" + host + ").");
    console.warn("   Local dev is much faster with Docker Postgres:");
    console.warn("   1. npm run db:local:provision");
    console.warn("   2. Set DATABASE_URL=" + LOCAL_DATABASE_URL);
    console.warn("   3. Re-run npm run dev:local");
    console.warn("");
    console.warn("   Continuing with Azure (expect network latency on every query).");
    console.warn("");
  } else {
    await ensureLocalPostgres();
    if (databaseUrl !== LOCAL_DATABASE_URL) {
      console.log("tip: standard local URL is", LOCAL_DATABASE_URL);
    }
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
      DATABASE_URL: databaseUrl,
      NEXTAUTH_URL: env.NEXTAUTH_URL || `http://localhost:${PORT}`,
    },
  });

  child.on("exit", (code) => process.exit(code ?? 0));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
