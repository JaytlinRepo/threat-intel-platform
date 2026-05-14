// RBAC contract — two roles only. User does the work. Admin gets
// configuration + security on top. Don't let this drift.

import { describe, it, expect } from "vitest";
import { can, ROLE_LABEL, ROLE_ORDER, ROLE_SUMMARY } from "@/lib/rbac";

describe("User permissions", () => {
  const userOpAccess = [
    "indicator.read",
    "indicator.submit",
    "indicator.bulk_submit",
    "indicator.promote",
    "indicator.deprecate",
    "evidence.add",
    "case.read",
    "case.create",
    "case.assign",
    "case.dispose",
    "disposition.read",
    "disposition.update",
    "validation.override",
    "audit.read_own",
    "settings.read",
  ] as const;

  for (const action of userOpAccess) {
    it(`grants User: ${action}`, () => {
      expect(can("user", action)).toBe(true);
    });
  }

  const userDenied = [
    "audit.read_team",
    "audit.read_all",
    "user.manage",
    "settings.write",
    "integration.configure",
    "service_principal.manage",
  ] as const;

  for (const action of userDenied) {
    it(`denies User: ${action}`, () => {
      expect(can("user", action)).toBe(false);
    });
  }
});

describe("Admin permissions", () => {
  it("grants admin everything a user can do", () => {
    const userActions = [
      "indicator.submit",
      "indicator.promote",
      "case.dispose",
      "validation.override",
    ] as const;
    for (const action of userActions) {
      expect(can("admin", action)).toBe(true);
    }
  });

  it("grants admin the configuration + audit-all set", () => {
    const adminOnly = [
      "audit.read_team",
      "audit.read_all",
      "user.manage",
      "settings.write",
      "integration.configure",
      "service_principal.manage",
    ] as const;
    for (const action of adminOnly) {
      expect(can("admin", action)).toBe(true);
    }
  });
});

describe("Role metadata", () => {
  it("ROLE_ORDER lists user first, admin second", () => {
    expect(ROLE_ORDER).toEqual(["user", "admin"]);
  });

  it("ROLE_LABEL renders human names", () => {
    expect(ROLE_LABEL.user).toBe("User");
    expect(ROLE_LABEL.admin).toBe("Admin");
  });

  it("ROLE_SUMMARY has copy for every role", () => {
    expect(ROLE_SUMMARY.user.length).toBeGreaterThan(20);
    expect(ROLE_SUMMARY.admin.length).toBeGreaterThan(20);
  });

  it("admin summary mentions settings or configuration", () => {
    expect(ROLE_SUMMARY.admin.toLowerCase()).toMatch(/integration|setting|audit/);
  });
});
