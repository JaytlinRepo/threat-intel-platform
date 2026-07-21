import { describe, expect, it } from "vitest";
import { demoLoginEnabled } from "@/lib/auth/demo-login-enabled";

describe("demoLoginEnabled", () => {
  it("is disabled when unset (fail closed)", () => {
    const prev = process.env.DEMO_LOGIN_ENABLED;
    delete process.env.DEMO_LOGIN_ENABLED;
    expect(demoLoginEnabled()).toBe(false);
    process.env.DEMO_LOGIN_ENABLED = prev;
  });

  it("is enabled when DEMO_LOGIN_ENABLED=1", () => {
    const prev = process.env.DEMO_LOGIN_ENABLED;
    process.env.DEMO_LOGIN_ENABLED = "1";
    expect(demoLoginEnabled()).toBe(true);
    process.env.DEMO_LOGIN_ENABLED = prev;
  });

  it("is disabled when DEMO_LOGIN_ENABLED=0", () => {
    const prev = process.env.DEMO_LOGIN_ENABLED;
    process.env.DEMO_LOGIN_ENABLED = "0";
    expect(demoLoginEnabled()).toBe(false);
    process.env.DEMO_LOGIN_ENABLED = prev;
  });
});
