import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { isPersistenceEnabled, isPersistenceEnabledClient } from "@/lib/persistence/config";

describe("persistence config", () => {
  const env = process.env;

  beforeEach(() => {
    process.env = { ...env };
  });

  afterEach(() => {
    process.env = env;
  });

  it("enables server persistence when DATABASE_URL is set", () => {
    delete process.env.USE_PERSISTENCE;
    delete process.env.DATABASE_URL;
    expect(isPersistenceEnabled()).toBe(false);

    process.env.DATABASE_URL = "postgresql://localhost/test";
    expect(isPersistenceEnabled()).toBe(true);
  });

  it("disables server persistence when USE_PERSISTENCE=0", () => {
    process.env.DATABASE_URL = "postgresql://localhost/test";
    process.env.USE_PERSISTENCE = "0";
    expect(isPersistenceEnabled()).toBe(false);
  });

  it("reports why persistence is disabled", async () => {
    const { persistenceDisabledReason } = await import("@/lib/persistence/config");
    delete process.env.USE_PERSISTENCE;
    delete process.env.DATABASE_URL;
    delete process.env.PERSISTENCE_API_URL;
    expect(persistenceDisabledReason()).toBe("database_unconfigured");

    process.env.USE_PERSISTENCE = "0";
    process.env.DATABASE_URL = "postgresql://localhost/test";
    expect(persistenceDisabledReason()).toBe("explicitly_disabled");
  });

  it("enables client sync unless explicitly disabled", () => {
    delete process.env.NEXT_PUBLIC_USE_PERSISTENCE;
    expect(isPersistenceEnabledClient()).toBe(true);
    process.env.NEXT_PUBLIC_USE_PERSISTENCE = "0";
    expect(isPersistenceEnabledClient()).toBe(false);
  });
});
