import { describe, expect, it } from "vitest";
import {
  DEFAULT_DEMO_ADMIN_ID,
  DEFAULT_DEMO_USER_ID,
  GLOBEX_DEMO_USER_ID,
} from "@/lib/demo-session";
import { PLATFORM_ADMIN_DEMO_USER_ID } from "@/lib/seed-platform-admin";
import { resolveDemoSeedUser, isDemoSeedUserId } from "@/lib/auth/resolve-demo-user";
import {
  TENANT_ACME,
  TENANT_GLOBEX,
  TENANT_THREATGRID_INTERNAL,
} from "@/lib/tenants/registry";

describe("resolveDemoSeedUser", () => {
  it("maps Acme demo analysts to the Acme tenant", () => {
    const user = resolveDemoSeedUser(DEFAULT_DEMO_USER_ID);
    expect(user?.fullName).toBe("Priya Iyer");
    expect(user?.tenantId).toBe(TENANT_ACME.id);
  });

  it("maps Acme demo admins to the Acme tenant", () => {
    const user = resolveDemoSeedUser(DEFAULT_DEMO_ADMIN_ID);
    expect(user?.role).toBe("admin");
    expect(user?.tenantId).toBe(TENANT_ACME.id);
  });

  it("maps Globex personas to the Globex tenant", () => {
    const user = resolveDemoSeedUser(GLOBEX_DEMO_USER_ID);
    expect(user?.email).toContain("globex");
    expect(user?.tenantId).toBe(TENANT_GLOBEX.id);
  });

  it("maps the platform admin persona to the internal tenant", () => {
    const user = resolveDemoSeedUser(PLATFORM_ADMIN_DEMO_USER_ID);
    expect(user?.tenantId).toBe(TENANT_THREATGRID_INTERNAL.id);
  });

  it("rejects unknown user ids", () => {
    expect(resolveDemoSeedUser("u_not_real")).toBeNull();
    expect(isDemoSeedUserId("u_not_real")).toBe(false);
  });
});
