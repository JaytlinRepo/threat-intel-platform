import { describe, expect, it } from "vitest";
import {
  DEFAULT_DEMO_ADMIN_ID,
  DEFAULT_DEMO_USER_ID,
  GLOBEX_DEMO_USER_ID,
} from "@/lib/demo-session";
import { PLATFORM_ADMIN_DEMO_USER_ID } from "@/lib/seed-platform-admin";
import {
  isDemoSeedUserId,
  isEnterpriseDemoSwitchPersonaId,
  resolveDemoSeedUser,
} from "@/lib/auth/resolve-demo-user";
import { TENANT_ACME, TENANT_GLOBEX, TENANT_THREATGRID_INTERNAL } from "@/lib/tenants/registry";

describe("resolveDemoSeedUser", () => {
  it("maps Acme demo analysts to the Acme tenant", () => {
    const user = resolveDemoSeedUser(DEFAULT_DEMO_USER_ID);
    expect(user?.tenantId).toBe(TENANT_ACME.id);
  });

  it("maps Acme demo admin to the Acme tenant", () => {
    const user = resolveDemoSeedUser(DEFAULT_DEMO_ADMIN_ID);
    expect(user?.tenantId).toBe(TENANT_ACME.id);
  });

  it("maps Globex demo users to the Globex tenant", () => {
    const user = resolveDemoSeedUser(GLOBEX_DEMO_USER_ID);
    expect(user?.tenantId).toBe(TENANT_GLOBEX.id);
  });

  it("maps platform admin demo to the internal tenant", () => {
    const user = resolveDemoSeedUser(PLATFORM_ADMIN_DEMO_USER_ID);
    expect(user?.tenantId).toBe(TENANT_THREATGRID_INTERNAL.id);
  });
});

describe("isEnterpriseDemoSwitchPersonaId", () => {
  it("allows only Acme Priya/Kira", () => {
    expect(isEnterpriseDemoSwitchPersonaId(DEFAULT_DEMO_USER_ID)).toBe(true);
    expect(isEnterpriseDemoSwitchPersonaId(DEFAULT_DEMO_ADMIN_ID)).toBe(true);
    expect(isEnterpriseDemoSwitchPersonaId(GLOBEX_DEMO_USER_ID)).toBe(false);
    expect(isEnterpriseDemoSwitchPersonaId(PLATFORM_ADMIN_DEMO_USER_ID)).toBe(false);
    expect(isDemoSeedUserId(PLATFORM_ADMIN_DEMO_USER_ID)).toBe(true);
  });
});
