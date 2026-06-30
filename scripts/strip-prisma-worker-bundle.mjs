#!/usr/bin/env node
/**
 * Remove Prisma query engine artifacts from the OpenNext Worker bundle.
 * Run after `opennextjs-cloudflare build` when CLOUDFLARE_WORKER_BUILD=1.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const serverRoot = path.join(root, ".open-next/server-functions/default");

function rmrf(target) {
  if (fs.existsSync(target)) {
    fs.rmSync(target, { recursive: true, force: true });
  }
}

if (!fs.existsSync(serverRoot)) {
  console.error("strip-prisma-worker-bundle: missing .open-next/server-functions/default — run cf:build first");
  process.exit(1);
}

const removals = [
  path.join(serverRoot, "node_modules/.prisma"),
  path.join(serverRoot, "node_modules/@prisma/adapter-pg"),
  path.join(serverRoot, "node_modules/@prisma/client/runtime"),
  path.join(serverRoot, "node_modules/pg"),
  path.join(serverRoot, "node_modules/pg-connection-string"),
  path.join(serverRoot, "node_modules/pg-pool"),
  path.join(serverRoot, "node_modules/pg-protocol"),
  path.join(serverRoot, "node_modules/pg-types"),
  path.join(serverRoot, "node_modules/pgpass"),
  path.join(serverRoot, "node_modules/postgres-array"),
  path.join(serverRoot, "node_modules/postgres-bytea"),
  path.join(serverRoot, "node_modules/postgres-date"),
  path.join(serverRoot, "node_modules/postgres-interval"),
];

for (const target of removals) {
  rmrf(target);
}

const prismaClientDir = path.join(serverRoot, "node_modules/@prisma/client");
rmrf(prismaClientDir);
fs.mkdirSync(prismaClientDir, { recursive: true });

const stubPkg = {
  name: "@prisma/client",
  main: "index.js",
  types: "index.d.ts",
};

const stubJs = `
class PrismaClient {
  constructor() {
    throw new Error("Prisma is disabled on Cloudflare Workers — use PERSISTENCE_API_URL (Azure API tier).");
  }
}
const Prisma = { sql: () => { throw new Error("Prisma disabled on Workers"); } };
module.exports = { PrismaClient, Prisma };
`;

fs.writeFileSync(path.join(prismaClientDir, "package.json"), JSON.stringify(stubPkg, null, 2));
fs.writeFileSync(path.join(prismaClientDir, "index.js"), stubJs);
fs.writeFileSync(path.join(prismaClientDir, "default.js"), stubJs);

console.log("strip-prisma-worker-bundle: removed Prisma engine + pg from Worker bundle");
