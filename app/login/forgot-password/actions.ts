"use server";

import {
  completePasswordResetByEmailToken,
  completePasswordResetByPhoneCode,
  requestPasswordReset,
  resendPasswordResetPhone,
  type RequestPasswordResetResult,
} from "@/lib/auth/password-reset";
import { passwordLoginEnabled } from "@/lib/auth/password-login-enabled";

export async function forgotPasswordAction(contact: string): Promise<RequestPasswordResetResult> {
  if (!passwordLoginEnabled()) {
    throw new Error("Password reset is not available on this deployment");
  }
  return requestPasswordReset(contact);
}

export async function resetPasswordByEmailAction(
  emailToken: string,
  password: string,
  confirmPassword: string
) {
  return completePasswordResetByEmailToken(emailToken, password, confirmPassword);
}

export async function resetPasswordByPhoneAction(
  publicToken: string,
  code: string,
  password: string,
  confirmPassword: string
) {
  return completePasswordResetByPhoneCode(publicToken, code, password, confirmPassword);
}

export async function resendPasswordResetPhoneAction(publicToken: string) {
  return resendPasswordResetPhone(publicToken);
}
