import { afterEach, describe, expect, it, vi } from "vitest";
import { isAuthenticatedPlatformOperator } from "@/lib/auth/platform-operator-access";

vi.mock("next-auth", () => ({
  getServerSession: vi.fn(),
}));

vi.mock("@/lib/persistence/config", () => ({
  isPersistenceEnabled: () => false,
  defaultTenantId: () => "tenant_demo",
}));

import { getServerSession } from "next-auth";

describe("isAuthenticatedPlatformOperator", () => {
  const env = process.env;

  afterEach(() => {
    process.env = { ...env };
    delete process.env.ADMIN_EMAILS;
    delete process.env.PLATFORM_OPERATOR_EMAILS;
    delete process.env.PLATFORM_OPERATOR_ALLOW_DEMO;
    vi.mocked(getServerSession).mockReset();
  });

  it("allows operator email from Entra session", async () => {
    delete process.env.PLATFORM_OPERATOR_EMAILS;
    process.env.ADMIN_EMAILS = "ops@corp.io";
    vi.mocked(getServerSession).mockResolvedValue({
      user: { email: "ops@corp.io" },
    } as never);

    await expect(isAuthenticatedPlatformOperator("u_anyone")).resolves.toBe(true);
  });

  it("denies demo persona without PLATFORM_OPERATOR_ALLOW_DEMO", async () => {
    delete process.env.PLATFORM_OPERATOR_EMAILS;
    process.env.ADMIN_EMAILS = "kira.volkov@acmefinancial.com";
    delete process.env.PLATFORM_OPERATOR_ALLOW_DEMO;
    vi.mocked(getServerSession).mockResolvedValue(null);

    await expect(isAuthenticatedPlatformOperator("u_kira")).resolves.toBe(false);
  });

  it("allows demo persona when explicitly enabled and email is allowlisted", async () => {
    delete process.env.PLATFORM_OPERATOR_EMAILS;
    process.env.ADMIN_EMAILS = "kira.volkov@acmefinancial.com";
    process.env.PLATFORM_OPERATOR_ALLOW_DEMO = "1";
    vi.mocked(getServerSession).mockResolvedValue(null);

    await expect(isAuthenticatedPlatformOperator("u_kira")).resolves.toBe(true);
    await expect(isAuthenticatedPlatformOperator("u_priya")).resolves.toBe(false);
  });
});
