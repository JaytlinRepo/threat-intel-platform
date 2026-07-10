// RBAC contract — two roles only. User does the work. Admin gets
// configuration + security on top. Don't let this drift.

import { describe, it, expect } from "vitest";
import { can, canEdit, canRead, canSubmit, canUser, ROLE_LABEL, ROLE_ORDER, ROLE_SUMMARY } from "@/lib/rbac";
import type { User } from "@/lib/types";

const baseUser: User = {
  id: "u_test",
  fullName: "Test User",
  email: "test@example.com",
  role: "user",
  team: "tier_1_soc",
};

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
    expect(ROLE_LABEL.admin).toBe("Tenant admin");
  });

  it("ROLE_SUMMARY has copy for every role", () => {
    expect(ROLE_SUMMARY.user.length).toBeGreaterThan(20);
    expect(ROLE_SUMMARY.admin.length).toBeGreaterThan(20);
  });

  it("admin summary mentions settings or configuration", () => {
    expect(ROLE_SUMMARY.admin.toLowerCase()).toMatch(/integration|setting|audit/);
  });
});

describe("canSubmit per-user permission", () => {
  it("returns false when user is missing", () => {
    expect(canSubmit(undefined)).toBe(false);
    expect(canSubmit(null)).toBe(false);
    expect(canRead(undefined)).toBe(false);
    expect(canEdit(null)).toBe(false);
    expect(canUser(undefined, "indicator.read")).toBe(false);
  });

  it("returns true for admins regardless of canSubmitIndicators", () => {
    expect(canSubmit({ ...baseUser, role: "admin" })).toBe(true);
    expect(canSubmit({ ...baseUser, role: "admin", canSubmitIndicators: false })).toBe(true);
  });

  it("returns true for non-admin users when canSubmitIndicators is true", () => {
    expect(canSubmit({ ...baseUser, canSubmitIndicators: true })).toBe(true);
  });

  it("returns false for non-admin users without canSubmitIndicators", () => {
    expect(canSubmit(baseUser)).toBe(false);
    expect(canSubmit({ ...baseUser, canSubmitIndicators: false })).toBe(false);
  });

  it("requires edit permission to submit", () => {
    expect(
      canSubmit({ ...baseUser, canEdit: false, canSubmitIndicators: true })
    ).toBe(false);
  });
});

describe("canRead and canEdit per-user permissions", () => {
  it("defaults read and edit to allowed for role user", () => {
    expect(canRead(baseUser)).toBe(true);
    expect(canEdit(baseUser)).toBe(true);
  });

  it("denies read when explicitly revoked", () => {
    expect(canRead({ ...baseUser, canRead: false })).toBe(false);
    expect(canEdit({ ...baseUser, canRead: false, canEdit: true })).toBe(false);
  });

  it("denies edit when explicitly revoked", () => {
    expect(canEdit({ ...baseUser, canEdit: false })).toBe(false);
    expect(canUser({ ...baseUser, canEdit: false }, "indicator.promote")).toBe(false);
  });

  it("allows read-only users to read but not promote", () => {
    const viewer = { ...baseUser, canEdit: false, canSubmitIndicators: false };
    expect(canUser(viewer, "indicator.read")).toBe(true);
    expect(canUser(viewer, "indicator.promote")).toBe(false);
    expect(canSubmit(viewer)).toBe(false);
  });
});
