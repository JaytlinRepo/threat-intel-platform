import { describe, expect, it } from "vitest";
import { getDb, getActiveDbClient, runInTransaction } from "@/lib/db/transaction-context";
import { withTenantContext } from "@/lib/db/tenant-context";

describe("transaction context", () => {
  it("getDb returns global prisma when no active transaction", () => {
    expect(getActiveDbClient()).toBeUndefined();
    expect(getDb()).toBeDefined();
  });
});

describe.skipIf(!process.env.DATABASE_URL)("transaction context with database", () => {
  it("withTenantContext sets active db client for nested getDb calls", async () => {
    await withTenantContext("tenant_acme_prod", async () => {
      const active = getActiveDbClient();
      expect(active).toBeDefined();
      expect(getDb()).toBe(active);
    });
    expect(getActiveDbClient()).toBeUndefined();
  });

  it("runInTransaction reuses outer client when nested", async () => {
    await withTenantContext("tenant_acme_prod", async () => {
      const outer = getActiveDbClient();
      await runInTransaction(async (inner) => {
        expect(inner).toBe(outer);
      });
    });
  });
});
