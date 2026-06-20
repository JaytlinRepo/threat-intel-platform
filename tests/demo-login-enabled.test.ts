import { describe, expect, it } from "vitest";
import { demoLoginEnabled } from "@/lib/auth/demo-login-enabled";

describe("demoLoginEnabled", () => {
  it("is enabled by default", () => {
    expect(demoLoginEnabled()).toBe(true);
  });

  it("is disabled when DEMO_LOGIN_ENABLED=0", () => {
    const prev = process.env.DEMO_LOGIN_ENABLED;
    process.env.DEMO_LOGIN_ENABLED = "0";
    expect(demoLoginEnabled()).toBe(false);
    process.env.DEMO_LOGIN_ENABLED = prev;
  });
});
