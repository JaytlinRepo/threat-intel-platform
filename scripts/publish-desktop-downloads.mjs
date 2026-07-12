#!/usr/bin/env node
/**
 * Copy electron-builder outputs into public/downloads for the landing page.
 * Run after: npm run desktop:dist
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const releaseDir = join(root, "desktop", "release");
const outDir = join(root, "public", "downloads");

mkdirSync(outDir, { recursive: true });

if (!existsSync(releaseDir)) {
  console.error("No desktop/release — run: npm run desktop:dist");
  process.exit(1);
}

const files = readdirSync(releaseDir);
const dmg = files.find((name) => name.endsWith(".dmg") && !name.includes("blockmap"));
const exe = files.find(
  (name) => name.endsWith(".exe") && !name.includes("blockmap") && !name.includes("uninstaller")
);

if (!dmg && !exe) {
  console.error("No .dmg or .exe found in desktop/release");
  process.exit(1);
}

if (dmg) {
  const dest = join(outDir, "Intellescope-mac.dmg");
  copyFileSync(join(releaseDir, dmg), dest);
  console.log(`wrote ${dest} (from ${dmg})`);
}

if (exe) {
  const dest = join(outDir, "Intellescope-windows-setup.exe");
  copyFileSync(join(releaseDir, exe), dest);
  console.log(`wrote ${dest} (from ${exe})`);
}
