#!/usr/bin/env node
/** Export env file as shell `export KEY=value` lines (safe for values with spaces/<>). */
import { readFileSync } from "node:fs";
import { parseEnvFile } from "./resolve-local-dev-env.mjs";

const file = process.argv[2];
if (!file) {
  console.error("Usage: node scripts/load-env-file.mjs <path>");
  process.exit(1);
}

const env = parseEnvFile(readFileSync(file, "utf8"));
for (const [key, value] of Object.entries(env)) {
  process.stdout.write(`export ${key}=${JSON.stringify(value)}\n`);
}
