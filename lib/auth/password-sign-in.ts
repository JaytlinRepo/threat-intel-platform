import { getUserWithPasswordByEmail } from "@/lib/auth/password-repository";
import { verifyPassword } from "@/lib/auth/password";
import { checkLoginRateLimit, clearLoginRateLimit } from "@/lib/auth/login-rate-limit";
import { startMfaChallenge, type MfaChallengeView } from "@/lib/auth/mfa";
import { inAppMfaEnabled } from "@/lib/auth/mfa-required";
import { withAuthDatabaseFallback } from "@/lib/auth/db-resilience";
import { SIGN_IN_UNAVAILABLE_MESSAGE } from "@/lib/auth/action-error";

const INVALID_CREDENTIALS = "Incorrect email or password.";

export type PasswordSignInResult = MfaChallengeView | { sessionReady: true };

export async function beginPasswordSignIn(
  email: string,
  password: string
): Promise<PasswordSignInResult> {
  const normalized = email.trim();
  if (!normalized || !password) throw new Error(INVALID_CREDENTIALS);
  if (!checkLoginRateLimit({ email: normalized })) {
    throw new Error("Too many sign-in attempts. Try again in a few minutes.");
  }

  try {
    const found = await withAuthDatabaseFallback(
      () => getUserWithPasswordByEmail(normalized),
      null
    );
    if (!found?.passwordHash || !verifyPassword(password, found.passwordHash)) {
      throw new Error(INVALID_CREDENTIALS);
    }
    clearLoginRateLimit(normalized);
    if (!inAppMfaEnabled()) return { sessionReady: true };
    return await startMfaChallenge({
      userId: found.user.id,
      tenantId: found.tenantId,
    });
  } catch (error) {
    if (error instanceof Error && error.message === INVALID_CREDENTIALS) throw error;
    if (error instanceof Error && /too many sign-in attempts/i.test(error.message)) {
      throw error;
    }
    console.error("[auth] password sign-in failed:", error);
    throw new Error(SIGN_IN_UNAVAILABLE_MESSAGE);
  }
}
