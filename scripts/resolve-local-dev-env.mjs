#!/usr/bin/env node
/**
 * Resolve env for local Next.js dev.
 * Local + dev share the Azure dev database (.env.dev.local).
 * .env.local supplies machine-specific overrides (NEXTAUTH_URL, vendor keys) — never DATABASE_URL.
 */
import { readFile } from "node:fs/promises";

export const DEV_POSTGRES_SERVER = "intellescope-pg-dev";
export const COMPANY_DEV_POSTGRES_SERVER = "intellescope-pg-io-dev";
export const PROD_POSTGRES_SERVER = "intellescope-pg-platform";
export const COMPANY_PROD_POSTGRES_SERVER = "intellescope-pg-io-platform";
export const LOCAL_DOCKER_DATABASE_URL =
  "postgresql://postgres:dev@localhost:5432/threat_intel";

const LOCAL_DEV_FILES = [".env.local", ".dev.vars"];

export function parseEnvFile(text) {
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

async function readEnvFile(path) {
  try {
    return parseEnvFile(await readFile(path, "utf8"));
  } catch {
    return {};
  }
}

export function databaseHost(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
}

export function isAzureHost(host) {
  return Boolean(host?.includes("postgres.database.azure.com"));
}

export function isLocalDockerDatabaseUrl(url) {
  const host = databaseHost(url);
  return host === "localhost" || host === "127.0.0.1";
}

export function isDevDatabaseUrl(url) {
  const host = databaseHost(url);
  return (
    host === `${DEV_POSTGRES_SERVER}.postgres.database.azure.com` ||
    host === `${COMPANY_DEV_POSTGRES_SERVER}.postgres.database.azure.com`
  );
}

export function isProdDatabaseUrl(url) {
  const host = databaseHost(url);
  return (
    host === `${PROD_POSTGRES_SERVER}.postgres.database.azure.com` ||
    host === `${COMPANY_PROD_POSTGRES_SERVER}.postgres.database.azure.com`
  );
}

/**
 * Validate local dev database routing — throws on misconfiguration.
 */
export function assertLocalDevDatabaseRouting(input) {
  const {
    databaseUrl,
    source,
    devEnvPresent,
    strayDatabaseUrls = [],
  } = input;

  const errors = [];

  if (source === "docker") {
    if (!isLocalDockerDatabaseUrl(databaseUrl)) {
      errors.push("LOCAL_DATABASE_MODE=docker requires localhost Postgres.");
    }
    return errors;
  }

  if (!devEnvPresent) {
    errors.push(
      "Missing .env.dev.local with DATABASE_URL. Copy env/dev.env.example → .env.dev.local."
    );
    return errors;
  }

  if (isProdDatabaseUrl(databaseUrl)) {
    errors.push(
      `Local dev must not use production Postgres (${PROD_POSTGRES_SERVER} / ${COMPANY_PROD_POSTGRES_SERVER}). Use .env.dev.local or .env.company.dev.local.`
    );
  }

  if (!isDevDatabaseUrl(databaseUrl)) {
    errors.push(
      `Local dev must use a shared dev database (${DEV_POSTGRES_SERVER} or ${COMPANY_DEV_POSTGRES_SERVER}). Got host: ${databaseHost(databaseUrl) ?? "invalid"}.`
    );
  }

  for (const { file, url } of strayDatabaseUrls) {
    if (!url?.trim()) continue;
    const host = databaseHost(url);
    if (host && host !== databaseHost(databaseUrl)) {
      errors.push(
        `${file} sets DATABASE_URL to ${host}, which conflicts with .env.dev.local. Remove DATABASE_URL from ${file}.`
      );
    }
    if (isProdDatabaseUrl(url)) {
      errors.push(`${file} must not point DATABASE_URL at production Postgres.`);
    }
  }

  return errors;
}

/**
 * Merge dev database config with local overrides.
 * Set LOCAL_DATABASE_MODE=docker to force Docker Postgres instead.
 * Never reads .env.production.local / .env.company.production.local —
 * those require CONFIRM_PRODUCTION via load-env-file / deploy scripts.
 */
export async function resolveLocalDevEnv() {
  const devEnv = await readEnvFile(".env.dev.local");
  const localEnv = await readEnvFile(".env.local");
  const useDocker = process.env.LOCAL_DATABASE_MODE === "docker";
  const devEnvPresent = Boolean(devEnv.DATABASE_URL?.trim());

  const strayDatabaseUrls = [];
  for (const file of LOCAL_DEV_FILES) {
    const env = file === ".env.local" ? localEnv : await readEnvFile(file);
    if (env.DATABASE_URL?.trim()) {
      strayDatabaseUrls.push({ file, url: env.DATABASE_URL.trim() });
    }
  }

  const localOverrides = { ...localEnv };
  delete localOverrides.DATABASE_URL;

  const merged = { ...devEnv, ...localOverrides };

  let databaseUrl;
  let source;
  if (useDocker) {
    databaseUrl = LOCAL_DOCKER_DATABASE_URL;
    source = "docker";
  } else if (devEnv.DATABASE_URL?.trim()) {
    databaseUrl = devEnv.DATABASE_URL.trim();
    source = "dev";
  } else if (merged.DATABASE_URL?.trim()) {
    databaseUrl = merged.DATABASE_URL.trim();
    source = "local";
  } else {
    databaseUrl = LOCAL_DOCKER_DATABASE_URL;
    source = "docker";
  }

  merged.DATABASE_URL = databaseUrl;
  merged.NEXTAUTH_URL = localEnv.NEXTAUTH_URL?.trim() || "http://localhost:3001";

  const routingErrors = assertLocalDevDatabaseRouting({
    databaseUrl,
    source,
    devEnvPresent,
    strayDatabaseUrls,
  });

  return {
    env: merged,
    databaseUrl,
    databaseHost: databaseHost(databaseUrl),
    source,
    routingErrors,
  };
}
