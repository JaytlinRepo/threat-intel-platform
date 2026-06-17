#!/usr/bin/env node
// Drop a stale `.next` dev cache before starting the server. Long HMR sessions
// can leave HTML pointing at CSS/JS chunks that 404 — the unstyled-page bug.

import { rm, stat } from "node:fs/promises";
import { join } from "node:path";

const NEXT_DIR = join(process.cwd(), ".next");

async function main() {
  try {
    await stat(NEXT_DIR);
    await rm(NEXT_DIR, { recursive: true, force: true });
    console.log("clean-dev-cache: removed stale .next/");
  } catch (err) {
    if (err && typeof err === "object" && "code" in err && err.code === "ENOENT") {
      return;
    }
    throw err;
  }
}

main();
