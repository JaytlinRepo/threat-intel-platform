import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

describe("withAuthDatabaseFallback", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
    vi.resetModules();
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.restoreAllMocks();
  });

  it("returns fallback when the database throws in local dev", async () => {
    process.env.DATABASE_URL = "postgresql://postgres:dev@localhost:5432/threat_intel";
    delete process.env.PRODUCTION_DATA_SECURITY;
    delete process.env.FEDRAMP_MODE;
    delete process.env.DEMO_LOGIN_ENABLED;

    const { withAuthDatabaseFallback } = await import("@/lib/auth/db-resilience");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    const result = await withAuthDatabaseFallback(
      async () => {
        throw new Error("Can't reach database server");
      },
      null
    );

    expect(result).toBeNull();
    expect(warn).toHaveBeenCalled();
  });

  it("rethrows when strict data security is enabled", async () => {
    process.env.DATABASE_URL = "postgresql://postgres:dev@localhost:5432/threat_intel";
    process.env.PRODUCTION_DATA_SECURITY = "1";

    const { withAuthDatabaseFallback } = await import("@/lib/auth/db-resilience");

    await expect(
      withAuthDatabaseFallback(async () => {
        throw new Error("Can't reach database server");
      }, null)
    ).rejects.toThrow("Can't reach database server");
  });
});
