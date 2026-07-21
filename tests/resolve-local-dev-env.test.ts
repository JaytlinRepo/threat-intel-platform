import { describe, expect, it } from "vitest";
import {
  assertLocalDevDatabaseRouting,
  DEV_POSTGRES_SERVER,
  isDevDatabaseUrl,
  isProdDatabaseUrl,
  PROD_POSTGRES_SERVER,
} from "../scripts/resolve-local-dev-env.mjs";

const DEV_URL = `postgresql://user:pass@${DEV_POSTGRES_SERVER}.postgres.database.azure.com:5432/threat_intel?sslmode=require`;
const PROD_URL = `postgresql://user:pass@${PROD_POSTGRES_SERVER}.postgres.database.azure.com:5432/threat_intel?sslmode=require`;

describe("assertLocalDevDatabaseRouting", () => {
  it("accepts the shared dev database", () => {
    expect(
      assertLocalDevDatabaseRouting({
        databaseUrl: DEV_URL,
        source: "dev",
        devEnvPresent: true,
        strayDatabaseUrls: [],
      })
    ).toEqual([]);
  });

  it("rejects production Postgres for local dev", () => {
    const errors = assertLocalDevDatabaseRouting({
      databaseUrl: PROD_URL,
      source: "dev",
      devEnvPresent: true,
      strayDatabaseUrls: [],
    });
    expect(errors.some((error: string) => error.includes("production Postgres"))).toBe(true);
  });

  it("rejects stray DATABASE_URL in .env.local", () => {
    const errors = assertLocalDevDatabaseRouting({
      databaseUrl: DEV_URL,
      source: "dev",
      devEnvPresent: true,
      strayDatabaseUrls: [
        {
          file: ".env.local",
          url: "postgresql://postgres:dev@localhost:5432/threat_intel",
        },
      ],
    });
    expect(errors.some((error: string) => error.includes(".env.local"))).toBe(true);
  });

  it("allows Docker mode on localhost", () => {
    expect(
      assertLocalDevDatabaseRouting({
        databaseUrl: "postgresql://postgres:dev@localhost:5432/threat_intel",
        source: "docker",
        devEnvPresent: false,
        strayDatabaseUrls: [],
      })
    ).toEqual([]);
  });
});

describe("database url helpers", () => {
  it("detects dev and prod hosts", () => {
    expect(isDevDatabaseUrl(DEV_URL)).toBe(true);
    expect(isProdDatabaseUrl(PROD_URL)).toBe(true);
    expect(isDevDatabaseUrl(PROD_URL)).toBe(false);
  });
});
