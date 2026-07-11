#!/usr/bin/env node
/** Export env file as shell `export KEY=value` lines (safe for values with spaces/<>). */
import { readFileSync } from "node:fs";
import { parseEnvFile } from "./resolve-local-dev-env.mjs";
import {
  assertProductionConfirmed,
  isProductionEnvFilePath,
} from "./production-guards.mjs";

const file = process.argv[2];
if (!file) {
  console.error("Usage: node scripts/load-env-file.mjs <path>");
  process.exit(1);
}

if (isProductionEnvFilePath(file)) {
  try {
    assertProductionConfirmed({
      action: `loading ${file}`,
      envFile: file,
      // Ignore ambient shell exports — the file path alone is the signal.
      env: {},
    });
  } catch (error) {
    if (error && error.code === "PRODUCTION_CONFIRM_REQUIRED") {
      process.exit(2);
    }
    throw error;
  }
}

const env = parseEnvFile(readFileSync(file, "utf8"));
for (const [key, value] of Object.entries(env)) {
  process.stdout.write(`export ${key}=${JSON.stringify(value)}\n`);
}
