/** User-facing fallback when a server action hits infrastructure failure. */
export const AUTH_UNAVAILABLE_MESSAGE =
  "We couldn't complete that request right now. Try again in a few minutes.";

export const SIGN_IN_UNAVAILABLE_MESSAGE =
  "Sign-in is temporarily unavailable. Try again in a few minutes.";

const PUBLIC_AUTH_ERRORS = new Set([
  SIGN_IN_UNAVAILABLE_MESSAGE,
  "Enter your email or phone number",
  "Enter a valid email address",
  "Phone number is required",
  "Enter a valid phone number with country code, e.g. +1 555 123 4567",
  "Enter a 10-digit phone number.",
  "Enter a valid phone number.",
  "Password reset is not available on this deployment",
  "Invalid or expired reset link",
  "Account not found",
  "Invalid or expired verification code",
  "Reset request not found or expired",
  "Too many incorrect codes. Request a new verification code.",
  "Verification code expired. Request a new code.",
  "No phone number on file for this account",
  "Incorrect email or password.",
  "We couldn't send a sign-in code. Try again in a few minutes.",
  "Enter a phone number to receive a text.",
  "That phone number is already in use.",
  "We couldn't send a text right now. Set up an authenticator instead.",
  "Authenticator setup expired. Start again.",
  "Authenticator is already on.",
  "Sign in required",
  "Password must be at least 12 characters.",
  "Password must contain at least one letter and one number.",
  "Passwords do not match.",
]);

export type AuthActionFailure = { error: string };

export function isAuthActionFailure(result: object): result is AuthActionFailure {
  return "error" in result && typeof (result as { error: unknown }).error === "string";
}

/**
 * Next.js production server actions digest thrown errors into the generic
 * "Server Components render" box. Return this string instead of throwing.
 */
export function publicAuthErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  if (message && PUBLIC_AUTH_ERRORS.has(message)) return message;
  console.error("[Auth] action failed:", error);
  return AUTH_UNAVAILABLE_MESSAGE;
}

/** Map NextAuth credentials failures to the login form copy. */
export function passwordSignInErrorMessage(error: string | null | undefined): string {
  if (error && /too many sign-in attempts/i.test(error)) return error;
  if (error === SIGN_IN_UNAVAILABLE_MESSAGE || error === AUTH_UNAVAILABLE_MESSAGE) {
    return SIGN_IN_UNAVAILABLE_MESSAGE;
  }
  return "Incorrect email or password.";
}
