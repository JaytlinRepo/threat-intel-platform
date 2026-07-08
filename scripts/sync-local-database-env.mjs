#!/usr/bin/env node
/**
 * Remove stray DATABASE_URL entries from .env.local and .dev.vars.
 * Dev database URL lives only in .env.dev.local.
 */
import { readFile, writeFile, access } from "node:fs/promises";

const TARGETS = [".env.local", ".dev.vars"];

async function fileExists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function stripDatabaseUrl(path) {
  if (!(await fileExists(path))) return false;

  const lines = (await readFile(path, "utf8")).split("\n");
  const kept = [];
  let removed = false;

  for (const line of lines) {
    if (line.trim().startsWith("DATABASE_URL=")) {
      removed = true;
      kept.push(
        "# DATABASE_URL — do not set here; local dev reads .env.dev.local (see env/dev.env.example)"
      );
      continue;
    }
    kept.push(line);
  }

  if (!removed) return false;

  await writeFile(path, kept.join("\n").replace(/\n+$/, "\n"));
  return true;
}

async function main() {
  let changed = 0;
  for (const path of TARGETS) {
    if (await stripDatabaseUrl(path)) {
      console.log(`stripped DATABASE_URL from ${path}`);
      changed += 1;
    }
  }
  if (changed === 0) {
    console.log("no stray DATABASE_URL in .env.local or .dev.vars");
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
