import { afterEach, describe, expect, it } from "vitest";
import { isPlatformOperatorEmail } from "@/lib/platform-operator";

describe("isPlatformOperatorEmail", () => {
  const env = process.env;

  afterEach(() => {
    process.env = { ...env };
  });

  it("returns false when allowlist is empty", () => {
    delete process.env.PLATFORM_OPERATOR_EMAILS;
    delete process.env.ADMIN_EMAILS;
    expect(isPlatformOperatorEmail("ops@example.com")).toBe(false);
  });

  it("matches ADMIN_EMAILS case-insensitively", () => {
    process.env.ADMIN_EMAILS = "Ops@Example.com, other@test.io";
    expect(isPlatformOperatorEmail("ops@example.com")).toBe(true);
    expect(isPlatformOperatorEmail("analyst@example.com")).toBe(false);
  });

  it("prefers PLATFORM_OPERATOR_EMAILS when set", () => {
    process.env.PLATFORM_OPERATOR_EMAILS = "platform@corp.io";
    process.env.ADMIN_EMAILS = "admin@corp.io";
    expect(isPlatformOperatorEmail("platform@corp.io")).toBe(true);
    expect(isPlatformOperatorEmail("admin@corp.io")).toBe(false);
  });
});
