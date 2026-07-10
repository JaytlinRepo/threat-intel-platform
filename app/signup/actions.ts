"use server";

import {
  completePendingSignupByEmailToken,
  completePendingSignupByPhoneCode,
  resendPendingSignupEmail,
  resendPendingSignupPhone,
} from "@/lib/ide/pending-signup";
import {
  ideSignupEnabled,
  signUpIdeAccount,
  type IdeSignupInput,
  type IdeSignupResult,
} from "@/lib/ide/signup";

export async function signUpAction(input: IdeSignupInput): Promise<IdeSignupResult> {
  if (!ideSignupEnabled()) {
    throw new Error("Signup is not enabled on this deployment");
  }
  return signUpIdeAccount(input);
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
