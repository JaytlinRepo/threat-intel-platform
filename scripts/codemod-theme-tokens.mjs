#!/usr/bin/env node
/**
 * Mechanical dark-palette → theme token migration for light mode.
 * Run: node scripts/codemod-theme-tokens.mjs
 */
import { readdirSync, readFileSync, writeFileSync, statSync } from "node:fs";
import { join, extname } from "node:path";

const ROOTS = ["app", "components", "lib"];
const EXTS = new Set([".tsx", ".ts", ".css"]);
const SKIP = new Set(["node_modules", ".next", "dist"]);

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const path = join(dir, name);
    const st = statSync(path);
    if (st.isDirectory()) walk(path, out);
    else if (EXTS.has(extname(name))) out.push(path);
  }
  return out;
}

function transform(source) {
  let s = source;
  // Brand text grey → foreground
  s = s.replace(/text-\[#D6D8D8\]\/(\d+)/g, "text-foreground/$1");
  s = s.replace(/text-\[#D6D8D8\]/g, "text-foreground");
  s = s.replace(/hover:text-\[#D6D8D8\]/g, "hover:text-foreground");
  // Canvas / CTA ink pairing
  s = s.replace(/bg-\[#0B1018\]/g, "bg-background");
  s = s.replace(/text-\[#0B1018\]/g, "text-primary-foreground");
  // Avatar solid fill (light-on-dark circle) → primary
  s = s.replace(/bg-\[#D6D8D8\]/g, "bg-primary");
  s = s.replace(/border-\[#D6D8D8\]\/(\d+)/g, "border-foreground/$1");
  s = s.replace(/border-\[#D6D8D8\]/g, "border-foreground");
  s = s.replace(/from-\[#D6D8D8\]/g, "from-foreground");
  s = s.replace(/to-\[#D6D8D8\]/g, "to-foreground");
  s = s.replace(/fill-\[#D6D8D8\]/g, "fill-foreground");
  s = s.replace(/stroke-\[#D6D8D8\]/g, "stroke-foreground");
  // White / black alpha washes → foreground-relative
  s = s.replace(/border-white\/(\d+)/g, "border-foreground/$1");
  s = s.replace(/bg-white\/\[(\d+\.?\d*)\]/g, "bg-foreground/[$1]");
  s = s.replace(/bg-white\/(\d+)/g, "bg-foreground/$1");
  s = s.replace(/hover:bg-white\/\[(\d+\.?\d*)\]/g, "hover:bg-foreground/[$1]");
  s = s.replace(/hover:bg-white\/(\d+)/g, "hover:bg-foreground/$1");
  s = s.replace(/ring-white\/(\d+)/g, "ring-foreground/$1");
  s = s.replace(/divide-white\/\[(\d+\.?\d*)\]/g, "divide-foreground/[$1]");
  s = s.replace(/divide-white\/(\d+)/g, "divide-foreground/$1");
  s = s.replace(/text-white\/(\d+)/g, "text-foreground/$1");
  // Leave bg-black/* — darkens both themes; converting to foreground would invert dark insets.
  return s;
}

const cwd = process.cwd();
let changed = 0;
for (const root of ROOTS) {
  const files = walk(join(cwd, root));
  for (const file of files) {
    // Skip theme infra / reports that intentionally keep print themes
    if (file.includes(`${join("lib", "theme.ts")}`)) continue;
    if (file.endsWith("indicator-report-document.tsx")) continue;
    const before = readFileSync(file, "utf8");
    const after = transform(before);
    if (after !== before) {
      writeFileSync(file, after);
      changed += 1;
    }
  }
}
console.log(`Updated ${changed} files`);
