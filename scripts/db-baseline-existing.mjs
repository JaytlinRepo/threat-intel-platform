#!/usr/bin/env node
/**
 * Mark squashed Prisma migrations as applied on a database that already has the schema
 * (e.g. after `prisma db push` or manual provisioning). Safe to re-run.
 *
 * Usage: DATABASE_URL=... npm run db:baseline-existing
 */

import { execSync } from "node:child_process";

const migrations = ["20260618000000_baseline", "20260618000001_rls"];

if (!process.env.DATABASE_URL?.trim()) {
  console.error("DATABASE_URL is required.");
  process.exit(1);
}

for (const name of migrations) {
  try {
    execSync(`npx prisma migrate resolve --applied ${name}`, {
      stdio: "inherit",
      env: process.env,
    });
    console.log(`Marked applied: ${name}`);
  } catch {
    console.log(`Skipped (already applied or rolled back): ${name}`);
  }
}

console.log("\nRun `npm run db:migrate:deploy` to verify — should report no pending migrations.");
