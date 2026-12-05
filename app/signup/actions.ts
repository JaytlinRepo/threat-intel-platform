"use server";

import {
  completePendingSignupByEmailToken,
  completePendingSignupByPhoneCode,
  resendPendingSignupEmail,
  resendPendingSignupPhone,
} from "@/lib/ide/pending-signup";
import { publicAuthErrorMessage } from "@/lib/auth/action-error";
import {
  ideSignupEnabled,
  signUpIdeAccount,
  type IdeSignupInput,
  type IdeSignupResult,
} from "@/lib/ide/signup";

export type SignUpActionResult =
  | { ok: true; data: IdeSignupResult }
  | { ok: false; error: string };

export async function signUpAction(input: IdeSignupInput): Promise<SignUpActionResult> {
  try {
    if (!ideSignupEnabled()) {
      return { ok: false, error: "Signup is not enabled on this deployment" };
    }
    const data = await signUpIdeAccount(input);
    return { ok: true, data };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/too many clients|database connections/i.test(message)) {
      return { ok: false, error: publicAuthErrorMessage(error) };
    }
    return {
      ok: false,
      error: message || "Signup failed. Try again.",
    };
  }
}

export async function signupVerifyEmailAction(emailToken: string) {
  return completePendingSignupByEmailToken(emailToken);
}

export async function signupVerifyPhoneAction(publicToken: string, code: string) {
  return completePendingSignupByPhoneCode(publicToken, code);
}

export async function signupResendEmailAction(publicToken: string) {
  return resendPendingSignupEmail(publicToken);
}

export async function signupResendPhoneAction(publicToken: string) {
  return resendPendingSignupPhone(publicToken);
}
