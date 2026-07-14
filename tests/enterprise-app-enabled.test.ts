import { afterEach, describe, expect, it } from "vitest";
import {
  enterpriseAppEnabled,
  enterpriseUiAllowedForUser,
} from "@/lib/enterprise-app-enabled";

describe("enterpriseAppEnabled", () => {
  const key = "ENTERPRISE_APP_ENABLED";
  let previous: string | undefined;

  afterEach(() => {
    if (previous === undefined) delete process.env[key];
    else process.env[key] = previous;
  });

  function snapshot() {
    previous = process.env[key];
  }

  it("is off by default", () => {
    snapshot();
    delete process.env[key];
    expect(enterpriseAppEnabled()).toBe(false);
  });

  it("is on only when explicitly set to 1", () => {
    snapshot();
    process.env[key] = "1";
    expect(enterpriseAppEnabled()).toBe(true);
    process.env[key] = "0";
    expect(enterpriseAppEnabled()).toBe(false);
  });

  it("allows demo seed users when enterprise app is off", () => {
    snapshot();
    delete process.env[key];
    expect(enterpriseUiAllowedForUser(null)).toBe(false);
    expect(enterpriseUiAllowedForUser("u_admin_intellescope_io_admin")).toBe(false);
    expect(enterpriseUiAllowedForUser("u_priya")).toBe(true);
    expect(enterpriseUiAllowedForUser("u_kira")).toBe(true);
  });
});
