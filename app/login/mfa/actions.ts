"use server";

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth/options";
import { loadSessionProfile } from "@/lib/auth/session-profile";
import { withAuthDatabaseFallback } from "@/lib/auth/db-resilience";
import {
  completeMfaWithOtp,
  resendMfaCode,
  saveMfaPhone,
  startMfaChallenge,
  type MfaChallengeView,
} from "@/lib/auth/mfa";
import { beginPasswordSignIn } from "@/lib/auth/password-sign-in";
import {
  publicAuthErrorMessage,
  type AuthActionFailure,
} from "@/lib/auth/action-error";
import type { MfaDeliveryChannel } from "@/lib/auth/mfa-required";

export type MfaActionResult =
  | MfaChallengeView
  | { sessionReady: true }
  | { loginToken: string }
  | AuthActionFailure;

export async function beginPasswordSignInAction(
  email: string,
  password: string
): Promise<MfaActionResult> {
  try {
    return await beginPasswordSignIn(email, password);
  } catch (error) {
    return { error: publicAuthErrorMessage(error) };
  }
}

export async function startSessionMfaAction(): Promise<MfaActionResult> {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.userId) throw new Error("Sign in required");
    let tenantId = session.tenantId;
    if (!tenantId) {
      const profile = await withAuthDatabaseFallback(
        () => loadSessionProfile(session.userId!),
        null
      );
      tenantId = profile?.tenantId;
    }
    if (!tenantId) throw new Error("Sign in required");
    return await startMfaChallenge({
      userId: session.userId,
      tenantId,
    });
  } catch (error) {
    return { error: publicAuthErrorMessage(error) };
  }
}

export async function verifyMfaCodeAction(
  publicToken: string,
  code: string
): Promise<MfaActionResult> {
  try {
    return await completeMfaWithOtp(publicToken, code);
  } catch (error) {
    return { error: publicAuthErrorMessage(error) };
  }
}

export async function resendMfaCodeAction(
  publicToken: string,
  channel?: MfaDeliveryChannel
): Promise<MfaActionResult> {
  try {
    return await resendMfaCode(publicToken, channel);
  } catch (error) {
    return { error: publicAuthErrorMessage(error) };
  }
}

export async function saveMfaPhoneAction(
  publicToken: string,
  phone: string
): Promise<MfaActionResult> {
  try {
    return await saveMfaPhone(publicToken, phone);
  } catch (error) {
    return { error: publicAuthErrorMessage(error) };
  }
}
