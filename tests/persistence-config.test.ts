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

  it("requires USE_PERSISTENCE and DATABASE_URL on server", () => {
    delete process.env.USE_PERSISTENCE;
    delete process.env.DATABASE_URL;
    expect(isPersistenceEnabled()).toBe(false);

    process.env.USE_PERSISTENCE = "1";
    process.env.DATABASE_URL = "postgresql://localhost/test";
    expect(isPersistenceEnabled()).toBe(true);
  });

  it("reads client flag independently", () => {
    delete process.env.NEXT_PUBLIC_USE_PERSISTENCE;
    expect(isPersistenceEnabledClient()).toBe(false);
    process.env.NEXT_PUBLIC_USE_PERSISTENCE = "1";
    expect(isPersistenceEnabledClient()).toBe(true);
  });
});
