import { describe, expect, it } from "vitest";
import {
  AUTH_UNAVAILABLE_MESSAGE,
  SIGN_IN_UNAVAILABLE_MESSAGE,
  isAuthActionFailure,
  passwordSignInErrorMessage,
  publicAuthErrorMessage,
} from "@/lib/auth/action-error";
import { isLookupAccountVerified } from "@/lib/auth/account-verification";
import { parseContactInput } from "@/lib/auth/identify-contact";
import { hashPassword, passwordStrengthError, verifyPassword } from "@/lib/auth/password";
import {
  assertSignupEmailAllowed,
  isSignupEmailAllowed,
  signupEmailPolicyError,
} from "@/lib/ide/signup-email-policy";

/**
 * Contract for the Lookup signup → sign-in → reset path.
 * Fixtures only — never a live customer mailbox. Live/e2e traffic must use
 * RFC reserved addresses (`example.com`, `*.test`) so Resend never fires.
 */
const YAHOO_FIXTURE = "ada@yahoo.com";
const WORK_FIXTURE = "analyst@acmecorp.com";
const RESET_FIXTURE = "lookup-reset@example.com";

describe("1. Sign up with a personal mailbox and set a password", () => {
  it("allows Yahoo for email/password signup", () => {
    expect(isSignupEmailAllowed(YAHOO_FIXTURE, "password")).toBe(true);
    expect(() => assertSignupEmailAllowed(YAHOO_FIXTURE, "password")).not.toThrow();
  });

  it("rejects a password that is too weak at signup", () => {
    expect(passwordStrengthError("password")).not.toBeNull();
    expect(passwordStrengthError("Analyst2026Access")).toBeNull();
  });

  it("verifies the same password that was hashed at signup", () => {
    const password = "Analyst2026Access";
    const passwordHash = hashPassword(password);
    expect(verifyPassword(password, passwordHash)).toBe(true);
    expect(verifyPassword("WrongPassword12", passwordHash)).toBe(false);
  });
});

describe("2. Sign in after setting a password", () => {
  it("maps a failed credentials result to incorrect email or password", () => {
    expect(passwordSignInErrorMessage("CredentialsSignin")).toBe("Incorrect email or password.");
    expect(passwordSignInErrorMessage(undefined)).toBe("Incorrect email or password.");
  });

  it("does not treat a database outage as a wrong password", () => {
    expect(passwordSignInErrorMessage(SIGN_IN_UNAVAILABLE_MESSAGE)).toBe(
      SIGN_IN_UNAVAILABLE_MESSAGE
    );
  });

  it("keeps the rate-limit message when NextAuth returns it", () => {
    expect(passwordSignInErrorMessage("Too many sign-in attempts. Try again in a few minutes.")).toBe(
      "Too many sign-in attempts. Try again in a few minutes."
    );
  });

  it("blocks Lookup until email or phone is verified — pending signup is not a session", () => {
    expect(isLookupAccountVerified({ emailVerifiedAt: null, phoneVerifiedAt: null })).toBe(false);
    expect(isLookupAccountVerified({ emailVerifiedAt: new Date(), phoneVerifiedAt: null })).toBe(
      true
    );
  });
});

describe("3. Password reset", () => {
  it("parses the recovery contact as an email", () => {
    expect(parseContactInput(RESET_FIXTURE)).toEqual({
      kind: "email",
      value: RESET_FIXTURE,
    });
  });

  it("hides Postgres connection exhaustion instead of the Next.js digest", () => {
    expect(
      publicAuthErrorMessage(
        new Error("Too many database connections opened: FATAL: sorry, too many clients already")
      )
    ).toBe(AUTH_UNAVAILABLE_MESSAGE);

    expect(
      publicAuthErrorMessage(
        new Error(
          "An error occurred in the Server Components render. The specific message is omitted in production builds to avoid leaking sensitive details."
        )
      )
    ).toBe(AUTH_UNAVAILABLE_MESSAGE);
  });

  it("treats a returned { error } as a form failure, not a thrown server action", () => {
    expect(isAuthActionFailure({ error: AUTH_UNAVAILABLE_MESSAGE })).toBe(true);
    expect(isAuthActionFailure({ channel: "email" })).toBe(false);
  });
});

describe("4. Sign up again with a company mailbox", () => {
  it("rejects custom work domains for email/password signup", () => {
    expect(isSignupEmailAllowed(WORK_FIXTURE, "password")).toBe(false);
    expect(signupEmailPolicyError(WORK_FIXTURE, "password")).toMatch(
      /reputable provider|Google or Microsoft/i
    );
  });

  it("allows that same work mailbox through Google or Microsoft SSO", () => {
    expect(isSignupEmailAllowed(WORK_FIXTURE, "sso")).toBe(true);
  });
});
