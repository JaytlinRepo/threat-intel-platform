#!/usr/bin/env node
/**
 * Cloudflare Worker build — no Prisma query engine (DB runs on Azure API tier).
 */

import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const env = { ...process.env, CLOUDFLARE_WORKER_BUILD: "1" };

function run(cmd, args) {
  const result = spawnSync(cmd, args, { cwd: root, env, stdio: "inherit" });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

run("npx", ["prisma", "generate", "--no-engine"]);
run("npx", ["opennextjs-cloudflare", "build"]);
run("node", ["scripts/strip-prisma-worker-bundle.mjs"]);

console.log("\ncf-build: Worker bundle ready (Prisma stripped — persistence via Azure API tier)");
