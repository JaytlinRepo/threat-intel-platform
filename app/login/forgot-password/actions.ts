"use server";

import {
  completePasswordResetByEmailToken,
  completePasswordResetByPhoneCode,
  requestPasswordReset,
  resendPasswordResetPhone,
  type RequestPasswordResetResult,
} from "@/lib/auth/password-reset";
import {
  publicAuthErrorMessage,
  type AuthActionFailure,
} from "@/lib/auth/action-error";
import { passwordLoginEnabled } from "@/lib/auth/password-login-enabled";

export type ForgotPasswordActionResult = RequestPasswordResetResult | AuthActionFailure;
export type ResetPasswordActionResult = { email: string } | AuthActionFailure;
export type ResendPasswordResetPhoneResult = { devCode?: string } | AuthActionFailure;

export async function forgotPasswordAction(
  contact: string
): Promise<ForgotPasswordActionResult> {
  try {
    if (!passwordLoginEnabled()) {
      return { error: "Password reset is not available on this deployment" };
    }
    return await requestPasswordReset(contact);
  } catch (error) {
    return { error: publicAuthErrorMessage(error) };
  }
}

export async function resetPasswordByEmailAction(
  emailToken: string,
  password: string,
  confirmPassword: string
): Promise<ResetPasswordActionResult> {
  try {
    return await completePasswordResetByEmailToken(emailToken, password, confirmPassword);
  } catch (error) {
    return { error: publicAuthErrorMessage(error) };
  }
}

export async function resetPasswordByPhoneAction(
  publicToken: string,
  code: string,
  password: string,
  confirmPassword: string
): Promise<ResetPasswordActionResult> {
  try {
    return await completePasswordResetByPhoneCode(publicToken, code, password, confirmPassword);
  } catch (error) {
    return { error: publicAuthErrorMessage(error) };
  }
}

export async function resendPasswordResetPhoneAction(
  publicToken: string
): Promise<ResendPasswordResetPhoneResult> {
  try {
    return await resendPasswordResetPhone(publicToken);
  } catch (error) {
    return { error: publicAuthErrorMessage(error) };
  }
}
