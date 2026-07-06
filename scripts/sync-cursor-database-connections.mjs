#!/usr/bin/env node
/**
 * Provision read-only DB viewer logins (if needed) and write Cursor/VS Code
 * SQLTools connections for Intellescope dev + production Postgres.
 *
 * Output (gitignored): .vscode/settings.json, .vscode/extensions.json
 * Secrets: .vscode/db-viewer.env
 */
import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, basename } from "node:path";
import pg from "pg";

const ROOT = join(import.meta.dirname, "..");
const VSCODE_DIR = join(ROOT, ".vscode");
const VIEWER_USER = "intellescope_viewer";

function parseEnvFile(text) {
  const values = {};
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }
  return values;
}

function parseDatabaseUrl(url) {
  const parsed = new URL(url);
  return {
    server: parsed.hostname,
    port: Number(parsed.port || 5432),
    database: parsed.pathname.replace(/^\//, "").split("?")[0],
    adminUser: decodeURIComponent(parsed.username),
    adminPassword: decodeURIComponent(parsed.password),
    ssl: parsed.searchParams.get("sslmode") !== "disable",
  };
}

async function readDatabaseUrl(envPath) {
  try {
    const text = await readFile(envPath, "utf8");
    const values = parseEnvFile(text);
    const url = values.DATABASE_URL?.trim();
    if (!url) return null;
    return { envPath, label: envPath.split("/").pop(), ...parseDatabaseUrl(url) };
  } catch {
    return null;
  }
}

async function loadOrCreateViewerPassword() {
  const secretsPath = join(VSCODE_DIR, "db-viewer.env");
  try {
    const text = await readFile(secretsPath, "utf8");
    const values = parseEnvFile(text);
    if (values.DB_VIEWER_PASSWORD) return values.DB_VIEWER_PASSWORD;
  } catch {
    // create below
  }
  const password = `Iv${randomBytes(18).toString("base64url")}!`;
  await mkdir(VSCODE_DIR, { recursive: true });
  await writeFile(
    secretsPath,
    `# Local read-only SQLTools login — do not commit (.vscode is gitignored)\nDB_VIEWER_PASSWORD=${password}\n`,
    "utf8"
  );
  return password;
}

function escapeLiteral(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

async function ensureViewerLogin(target, viewerPassword) {
  const client = new pg.Client({
    host: target.server,
    port: target.port,
    database: target.database,
    user: target.adminUser,
    password: target.adminPassword,
    ssl: target.ssl ? { rejectUnauthorized: true } : false,
  });

  await client.connect();
  try {
    const role = await client.query(`SELECT 1 FROM pg_roles WHERE rolname = $1`, [VIEWER_USER]);
    if (role.rowCount === 0) {
      await client.query(
        `CREATE ROLE ${VIEWER_USER} WITH LOGIN PASSWORD ${escapeLiteral(viewerPassword)}`
      );
      console.log(`  created role ${VIEWER_USER}`);
    } else {
      await client.query(
        `ALTER ROLE ${VIEWER_USER} WITH LOGIN PASSWORD ${escapeLiteral(viewerPassword)}`
      );
      console.log(`  updated password for ${VIEWER_USER}`);
    }

    await client.query(`GRANT CONNECT ON DATABASE ${quoteIdent(target.database)} TO ${VIEWER_USER}`);
    await client.query(`GRANT USAGE ON SCHEMA public TO ${VIEWER_USER}`);
    await client.query(`GRANT SELECT ON ALL TABLES IN SCHEMA public TO ${VIEWER_USER}`);
    await client.query(`GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO ${VIEWER_USER}`);
    await client.query(
      `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO ${VIEWER_USER}`
    );
    await client.query(
      `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON SEQUENCES TO ${VIEWER_USER}`
    );
  } finally {
    await client.end();
  }
}

function quoteIdent(name) {
  return `"${name.replace(/"/g, '""')}"`;
}

function isLocalHost(server) {
  return server === "localhost" || server === "127.0.0.1";
}

function connectionLabel(target, envPath) {
  const base = basename(envPath);
  if (isLocalHost(target.server)) return "Intellescope Local (read-only)";
  if (target.server.includes("intellescope-pg-dev")) return "Intellescope Azure Dev (read-only)";
  if (target.server.includes("intellescope-pg-platform")) return "Intellescope Production (read-only)";
  return `Intellescope ${base} (read-only)`;
}

function buildSqlToolsConnection(name, target, viewerPassword) {
  return {
    name,
    driver: "PostgreSQL",
    server: target.server,
    port: target.port,
    database: target.database,
    username: VIEWER_USER,
    password: viewerPassword,
    previewLimit: 200,
    pgOptions: target.ssl
      ? {
          ssl: {
            rejectUnauthorized: true,
          },
        }
      : {},
  };
}

async function writeWorkspaceConfig(connections) {
  await mkdir(VSCODE_DIR, { recursive: true });

  const settings = {
    "sqltools.useNodeRuntime": true,
    "sqltools.autoConnectTo": connections
      .filter((c) => c.name.includes("Local"))
      .map((c) => c.name),
    "sqltools.connections": connections,
    "sqltools.results.limit": 500,
    "sqltools.format": "upper",
  };

  await writeFile(join(VSCODE_DIR, "settings.json"), `${JSON.stringify(settings, null, 2)}\n`, "utf8");

  const extensions = {
    recommendations: ["mtxr.sqltools", "mtxr.sqltools-driver-pg"],
  };
  await writeFile(join(VSCODE_DIR, "extensions.json"), `${JSON.stringify(extensions, null, 2)}\n`, "utf8");

  const exploreSql = `-- Intellescope browse helpers (SQLTools)
-- Tenant-scoped tables use RLS. Set a tenant before browsing row data:
--   SET app.tenant_id = 'tenant_acme';

\\dt

SELECT id, name, "productKind", "idePlan" FROM "Tenant" ORDER BY "createdAt" DESC;

SELECT id, email, "fullName", role, "tenantId" FROM "User" ORDER BY "createdAt" DESC LIMIT 50;

SELECT id, "normalizedValue", "indicatorType", state, "tenantId"
FROM "Indicator"
ORDER BY "updatedAt" DESC NULLS LAST
LIMIT 50;
`;
  await writeFile(join(VSCODE_DIR, "explore-intellescope.sql"), exploreSql, "utf8");
}

async function main() {
  const targets = [];
  const devLocal = await readDatabaseUrl(join(ROOT, ".env.local"));
  const devEnv = await readDatabaseUrl(join(ROOT, ".env.dev.local"));
  const prodEnv = await readDatabaseUrl(join(ROOT, ".env.production.local"));

  if (devLocal) {
    targets.push({
      ...devLocal,
      connectionName: connectionLabel(devLocal, ".env.local"),
      optional: !isLocalHost(devLocal.server),
    });
  }
  if (
    prodEnv &&
    (!devLocal || prodEnv.server !== devLocal.server || prodEnv.database !== devLocal.database)
  ) {
    targets.push({
      ...prodEnv,
      connectionName: connectionLabel(prodEnv, ".env.production.local"),
      optional: true,
    });
  }
  if (
    devEnv &&
    devEnv.server !== devLocal?.server &&
    !targets.some((t) => t.server === devEnv.server)
  ) {
    targets.push({
      ...devEnv,
      connectionName: connectionLabel(devEnv, ".env.dev.local"),
      optional: true,
    });
  }

  if (targets.length === 0) {
    console.error("No DATABASE_URL found in .env.local or .env.production.local");
    process.exit(1);
  }

  const viewerPassword = await loadOrCreateViewerPassword();
  const connections = [];

  for (const target of targets) {
    console.log(`Provisioning viewer on ${target.connectionName} (${target.server})...`);
    try {
      await ensureViewerLogin(target, viewerPassword);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(`  skipped: ${message}`);
      if (target.optional) {
        console.warn(
          "  (Connection saved anyway — add your IP to the production firewall, then re-run npm run db:cursor:connect.)"
        );
      } else {
        console.error("  (Check Azure Postgres firewall allows your IP.)");
        process.exit(1);
      }
    }
    connections.push(buildSqlToolsConnection(target.connectionName, target, viewerPassword));
  }

  if (connections.length === 0) {
    console.error("No database connections could be provisioned.");
    process.exit(1);
  }

  await writeWorkspaceConfig(connections);

  console.log("");
  console.log("Cursor SQLTools workspace ready:");
  console.log("  .vscode/settings.json");
  console.log("  .vscode/extensions.json");
  console.log("  .vscode/explore-intellescope.sql");
  console.log("");
  console.log("Next in Cursor:");
  console.log("  1. Install extensions when prompted (SQLTools + PostgreSQL driver)");
  console.log("  2. Reload window");
  console.log("  3. Open SQLTools sidebar (database icon) — local connections auto-connect");
  console.log("  4. Open .vscode/explore-intellescope.sql and run queries");
  console.log("");
  console.log("While coding: close SQLTools / Prisma Studio — use npm run dev:local alone.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
