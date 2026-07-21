import { afterEach, describe, expect, it } from "vitest";
import {
  demoLoginEnabled,
  demoLoginProviderEnabled,
  demoLoginUserFlagsEnabled,
  userMayUseDemoLogin,
} from "@/lib/auth/demo-login-enabled";

describe("demo login access flags", () => {
  const keys = ["FEDRAMP_MODE", "DEMO_LOGIN_ENABLED", "DEMO_LOGIN_USER_FLAGS"] as const;
  const prior: Record<string, string | undefined> = {};

  afterEach(() => {
    for (const key of keys) {
      if (prior[key] === undefined) delete process.env[key];
      else process.env[key] = prior[key];
    }
  });

  function snapshotEnv() {
    for (const key of keys) prior[key] = process.env[key];
  }

  it("is disabled when DEMO_LOGIN_ENABLED is unset (fail closed)", () => {
    snapshotEnv();
    delete process.env.FEDRAMP_MODE;
    delete process.env.DEMO_LOGIN_ENABLED;
    delete process.env.DEMO_LOGIN_USER_FLAGS;
    expect(demoLoginEnabled()).toBe(false);
    expect(demoLoginProviderEnabled()).toBe(false);
  });

  it("enables public demo when DEMO_LOGIN_ENABLED=1", () => {
    snapshotEnv();
    delete process.env.FEDRAMP_MODE;
    process.env.DEMO_LOGIN_ENABLED = "1";
    delete process.env.DEMO_LOGIN_USER_FLAGS;
    expect(demoLoginEnabled()).toBe(true);
    expect(demoLoginProviderEnabled()).toBe(true);
  });

  it("disables public demo when DEMO_LOGIN_ENABLED=0", () => {
    snapshotEnv();
    delete process.env.FEDRAMP_MODE;
    process.env.DEMO_LOGIN_ENABLED = "0";
    delete process.env.DEMO_LOGIN_USER_FLAGS;
    expect(demoLoginEnabled()).toBe(false);
    expect(demoLoginProviderEnabled()).toBe(false);
    expect(userMayUseDemoLogin(true)).toBe(false);
  });

  it("allows flagged users when DEMO_LOGIN_USER_FLAGS=1 on prod", () => {
    snapshotEnv();
    delete process.env.FEDRAMP_MODE;
    process.env.DEMO_LOGIN_ENABLED = "0";
    process.env.DEMO_LOGIN_USER_FLAGS = "1";
    expect(demoLoginUserFlagsEnabled()).toBe(true);
    expect(demoLoginProviderEnabled()).toBe(true);
    expect(userMayUseDemoLogin(true)).toBe(true);
    expect(userMayUseDemoLogin(false)).toBe(false);
  });

  it("blocks all demos under FedRAMP", () => {
    snapshotEnv();
    process.env.FEDRAMP_MODE = "1";
    process.env.DEMO_LOGIN_ENABLED = "1";
    process.env.DEMO_LOGIN_USER_FLAGS = "1";
    expect(demoLoginEnabled()).toBe(false);
    expect(demoLoginProviderEnabled()).toBe(false);
    expect(userMayUseDemoLogin(true)).toBe(false);
  });
});
