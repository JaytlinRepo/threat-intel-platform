import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/password-login-enabled", () => ({
  passwordLoginEnabled: () => true,
}));

vi.mock("@/lib/auth/password-repository", () => ({
  getUserWithPasswordByEmail: vi.fn(),
  setUserPasswordHash: vi.fn(),
}));

vi.mock("@/lib/db/tenant-context", () => ({
  withAuthPhoneContext: (_phone: string, fn: () => unknown) => fn(),
  withAuthEmailContext: (_email: string, fn: () => unknown) => fn(),
}));

vi.mock("@/lib/db/transaction-context", () => ({
  getDb: () => ({
    user: { findFirst: vi.fn() },
  }),
}));

const deleteMany = vi.fn();
const create = vi.fn();

vi.mock("@/lib/db/client", () => ({
  prisma: {
    passwordResetRequest: {
      deleteMany: (...args: unknown[]) => deleteMany(...args),
      create: (...args: unknown[]) => create(...args),
    },
  },
}));

vi.mock("@/lib/email/transactional", () => ({
  sendPasswordResetEmailMessage: vi.fn(),
  appUrl: (path: string) => `https://intellescope.io${path}`,
}));

import { getUserWithPasswordByEmail } from "@/lib/auth/password-repository";
import { sendPasswordResetEmailMessage } from "@/lib/email/transactional";
import { requestPasswordReset } from "@/lib/auth/password-reset";
import { AUTH_UNAVAILABLE_MESSAGE } from "@/lib/auth/action-error";
import { forgotPasswordAction } from "@/app/login/forgot-password/actions";
import { isNonDeliverableEmailAddress } from "@/lib/email/non-deliverable";

const RESET_FIXTURE = "lookup-reset@example.com";

describe("password reset request", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("uses a non-deliverable fixture mailbox", () => {
    expect(isNonDeliverableEmailAddress(RESET_FIXTURE)).toBe(true);
  });

  it("does not throw when no account exists for the email (anti-enumeration)", async () => {
    vi.mocked(getUserWithPasswordByEmail).mockResolvedValue(null);
    await expect(requestPasswordReset(RESET_FIXTURE)).resolves.toEqual({
      channel: "email",
    });
    expect(deleteMany).not.toHaveBeenCalled();
    expect(sendPasswordResetEmailMessage).not.toHaveBeenCalled();
  });

  it("sends a reset email when a password-backed account exists", async () => {
    vi.mocked(getUserWithPasswordByEmail).mockResolvedValue({
      user: {
        id: "u_fixture",
        email: RESET_FIXTURE,
        fullName: "Fixture Analyst",
      },
      tenantId: "t_1",
      passwordHash: "scrypt$stored",
      productKind: "analyst_ide",
      idePlan: "free",
      accountVerified: true,
    } as never);
    deleteMany.mockResolvedValue({ count: 0 });
    create.mockResolvedValue({ id: "pr_1" });
    vi.mocked(sendPasswordResetEmailMessage).mockResolvedValue({
      delivered: true,
      results: [{ status: "sent" }],
    });

    await expect(requestPasswordReset(RESET_FIXTURE)).resolves.toEqual({
      channel: "email",
      devResetLink: undefined,
    });
    expect(create).toHaveBeenCalled();
    expect(sendPasswordResetEmailMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        email: RESET_FIXTURE,
        userId: "u_fixture",
      })
    );
  });

  it("surfaces a safe form error when the database is out of connections", async () => {
    vi.mocked(getUserWithPasswordByEmail).mockRejectedValue(
      new Error("Too many database connections opened: FATAL: sorry, too many clients already")
    );

    await expect(forgotPasswordAction(RESET_FIXTURE)).resolves.toEqual({
      error: AUTH_UNAVAILABLE_MESSAGE,
    });
  });
});
