import { describe, expect, it } from "vitest";
import {
  TENANT_ACME,
  TENANT_GLOBEX,
  TENANT_THREATGRID_INTERNAL,
  PLATFORM_TENANTS,
} from "@/lib/tenants/registry";

describe("tenant registry", () => {
  it("defines Acme, Globex, and platform admin bootstrap tenants", () => {
    expect(PLATFORM_TENANTS).toHaveLength(3);
    expect(TENANT_ACME.id).toBe("tenant_acme_prod");
    expect(TENANT_GLOBEX.id).toBe("tenant_globex_prod");
    expect(TENANT_THREATGRID_INTERNAL.id).toBe("tenant_threatgrid_internal");
  });
});

describe("demo session ids", () => {
  it("maps globex demo users to distinct ids", async () => {
    const { GLOBEX_DEMO_USER_ID, GLOBEX_DEMO_ADMIN_ID } = await import("@/lib/demo-session");
    expect(GLOBEX_DEMO_USER_ID).toBe("u_globex_analyst");
    expect(GLOBEX_DEMO_ADMIN_ID).toBe("u_globex_admin");
  });
});
