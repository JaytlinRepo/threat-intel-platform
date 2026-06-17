#!/usr/bin/env node
// Refuse build/verify while `next dev` is listening — both write to `.next` and
// interleaving corrupts webpack chunks (missing modules, CSS 404s).

import { execSync } from "node:child_process";

const PORT = process.env.DEV_PORT ?? "3001";

function portInUse(): boolean {
  try {
    const out = execSync(`lsof -i :${PORT} -sTCP:LISTEN -t`, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return Boolean(out);
  } catch {
    return false;
  }
}

if (portInUse()) {
  console.error(
    `\nguard-dev-cache: port ${PORT} is in use (next dev is probably running).\n` +
      `Stop the dev server before \`npm run build\` or \`npm run verify\` — sharing .next corrupts the cache.\n` +
      `  → Ctrl+C the dev terminal, or: pkill -f "next dev"\n` +
      `Then restart with: npm run dev\n`
  );
  process.exit(1);
}
