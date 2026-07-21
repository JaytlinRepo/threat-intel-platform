import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { platformAdminDemoLoginEnabled } from "@/lib/auth/platform-admin-login";

describe("platformAdminDemoLoginEnabled", () => {
  beforeEach(() => {
    delete process.env.DEMO_LOGIN_ENABLED;
    delete process.env.OPS_CONSOLE_ENABLED;
    delete process.env.PLATFORM_OPERATOR_ALLOW_DEMO;
  });

  afterEach(() => {
    delete process.env.DEMO_LOGIN_ENABLED;
    delete process.env.OPS_CONSOLE_ENABLED;
    delete process.env.PLATFORM_OPERATOR_ALLOW_DEMO;
  });

  it("is off unless all flags are set", () => {
    expect(platformAdminDemoLoginEnabled()).toBe(false);
    process.env.DEMO_LOGIN_ENABLED = "1";
    process.env.OPS_CONSOLE_ENABLED = "1";
    process.env.PLATFORM_OPERATOR_ALLOW_DEMO = "1";
    expect(platformAdminDemoLoginEnabled()).toBe(true);
  });

  it("respects DEMO_LOGIN_ENABLED=0", () => {
    process.env.DEMO_LOGIN_ENABLED = "0";
    process.env.OPS_CONSOLE_ENABLED = "1";
    process.env.PLATFORM_OPERATOR_ALLOW_DEMO = "1";
    expect(platformAdminDemoLoginEnabled()).toBe(false);
  });

  it("stays off when DEMO_LOGIN_ENABLED is unset", () => {
    process.env.OPS_CONSOLE_ENABLED = "1";
    process.env.PLATFORM_OPERATOR_ALLOW_DEMO = "1";
    expect(platformAdminDemoLoginEnabled()).toBe(false);
  });
});