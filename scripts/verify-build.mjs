#!/usr/bin/env node
// Post-build smoke check — ensures Next.js emitted CSS chunks. A passing `next
// build` can still leave a broken dev `.next` cache; this catches missing
// static assets in production output.

import { readdir, stat } from "node:fs/promises";
import { join } from "node:path";

const ROOT = process.cwd();
const CSS_DIR = join(ROOT, ".next", "static", "css");

async function countCssFiles(dir) {
  let count = 0;
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return 0;
  }
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      count += await countCssFiles(path);
    } else if (entry.name.endsWith(".css")) {
      count += 1;
    }
  }
  return count;
}

async function main() {
  const buildDir = join(ROOT, ".next");
  try {
    await stat(buildDir);
  } catch {
    console.error("verify-build: .next/ not found — run `npm run build` first.");
    process.exit(1);
  }

  const cssCount = await countCssFiles(CSS_DIR);
  if (cssCount === 0) {
    console.error(
      "verify-build: no CSS files under .next/static/css — styling will not load."
    );
    process.exit(1);
  }

  console.log(`verify-build: ok (${cssCount} CSS file${cssCount === 1 ? "" : "s"})`);
}

main();
