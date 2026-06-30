#!/usr/bin/env node
/**
 * Provision production Azure Postgres: migrate + multi-tenant seed + verification.
 * Usage: npm run db:provision:azure
 */

import { spawnSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";

function run(cmd, args) {
  const result = spawnSync(cmd, args, { stdio: "inherit", env: process.env });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

if (!process.env.DATABASE_URL?.trim()) {
  console.error("DATABASE_URL is required (Azure Postgres connection string).");
  process.exit(1);
}

console.log("Applying migrations to Azure Postgres...");
run("npx", ["prisma", "migrate", "deploy"]);

console.log("\nSeeding production tenants (Acme demo + Globex empty + platform internal)...");
process.env.NEXT_PUBLIC_DEMO_DATA = process.env.NEXT_PUBLIC_DEMO_DATA ?? "1";
run("npx", ["tsx", "prisma/seed.ts"]);

const prisma = new PrismaClient();
try {
  const tables = await prisma.$queryRaw`
    SELECT relname AS table_name, n_live_tup AS row_count
    FROM pg_stat_user_tables
    WHERE schemaname = 'public'
    ORDER BY n_live_tup DESC
  `;

  const tenants = await prisma.tenant.findMany({
    select: {
      id: true,
      name: true,
      _count: {
        select: {
          users: true,
          indicators: true,
          workspaces: true,
          workspaceObservations: true,
          campaigns: true,
          vulnerabilities: true,
          indicatorCveLinks: true,
          integrations: true,
        },
      },
    },
    orderBy: { name: "asc" },
  });

  console.log("\n── Tenant summary ──");
  for (const tenant of tenants) {
    const c = tenant._count;
    console.log(
      `  ${tenant.name} (${tenant.id}): ${c.users} users, ${c.indicators} indicators, ${c.workspaces} workspaces, ${c.integrations} integrations`
    );
  }

  console.log("\n── Table row counts (pg_stat) ──");
  for (const row of tables.slice(0, 15)) {
    console.log(`  ${row.table_name}: ${row.row_count}`);
  }
} finally {
  await prisma.$disconnect();
}

console.log("\nAzure production database is ready.");
