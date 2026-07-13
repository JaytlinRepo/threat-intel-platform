import { describe, expect, it, afterEach } from "vitest";
import { assertLocalDevDatabaseHost } from "@/lib/security/database-url";

describe("assertLocalDevDatabaseHost", () => {
  const original = { ...process.env };

  afterEach(() => {
    process.env = { ...original };
  });

  it("blocks production Postgres when local dev is locked", () => {
    process.env.LOCAL_DEV_DATABASE_LOCKED = "1";
    process.env.DATABASE_URL =
      "postgresql://user:pass@intellescope-pg-platform.postgres.database.azure.com:5432/threat_intel?sslmode=require";

    expect(() => assertLocalDevDatabaseHost()).toThrow(/production Postgres/);
  });

  it("allows the company Azure Dev Postgres host when local dev is locked", () => {
    process.env.LOCAL_DEV_DATABASE_LOCKED = "1";
    process.env.DATABASE_URL =
      "postgresql://user:pass@intellescope-pg-io-dev.postgres.database.azure.com:5432/threat_intel?sslmode=require";

    expect(() => assertLocalDevDatabaseHost()).not.toThrow();
  });

  it("allows the legacy shared-dev Postgres host when local dev is locked", () => {
    process.env.LOCAL_DEV_DATABASE_LOCKED = "1";
    process.env.DATABASE_URL =
      "postgresql://user:pass@intellescope-pg-dev.postgres.database.azure.com:5432/threat_intel?sslmode=require";

    expect(() => assertLocalDevDatabaseHost()).not.toThrow();
  });

  it("blocks company production Postgres when local dev is locked", () => {
    process.env.LOCAL_DEV_DATABASE_LOCKED = "1";
    process.env.DATABASE_URL =
      "postgresql://user:pass@intellescope-pg-io-platform.postgres.database.azure.com:5432/threat_intel?sslmode=require";

    expect(() => assertLocalDevDatabaseHost()).toThrow(/production Postgres/);
  });
});
