/** Lookup accounts must complete in-app MFA. Enterprise/Entra stays on the IdP. */

import { normalizePhoneNumber } from "@/lib/auth/phone";

export const MFA_PATH = "/login/mfa";
export const MFA_PHONE_REQUIRED_MESSAGE = "Enter a phone number to receive a text.";
export const MFA_PHONE_IN_USE_MESSAGE = "That phone number is already in use.";

export type MfaDeliveryChannel = "sms" | "email";
export type MfaChannel = MfaDeliveryChannel | "choose";

/** Off unless explicitly enabled. Production stays off until local MFA work ships. */
export function inAppMfaEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.IN_APP_MFA_ENABLED === "1";
}

export interface MfaFactors {
  email: string;
  fullName: string;
  maskedEmail: string;
  phone: string | null;
  maskedPhone: string | null;
}

export function maskEmailAddress(email: string): string {
  const trimmed = email.trim();
  const at = trimmed.indexOf("@");
  if (at < 1) return trimmed;
  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1);
  return `${local.slice(0, 1)}•••@${domain}`;
}

export function pickMfaChannel(_factors?: Pick<MfaFactors, "phone">): MfaChannel {
  return "choose";
}

export function mfaNeedsPhoneCapture(factors: Pick<MfaFactors, "phone">): boolean {
  return !factors.phone;
}

/** Phone already on the account, or a number the user just entered. */
export function resolveMfaSmsPhone(
  storedPhone: string | null,
  phoneRaw?: string | null
): string {
  const entered = phoneRaw?.trim();
  if (entered) return normalizePhoneNumber(entered);
  if (storedPhone) return storedPhone;
  throw new Error(MFA_PHONE_REQUIRED_MESSAGE);
}

export function sessionNeedsInAppMfa(token: {
  userId?: string | null;
  mfaSatisfied?: boolean;
  productKind?: string | null;
}): boolean {
  if (!inAppMfaEnabled()) return false;
  if (!token.userId) return false;
  if (token.mfaSatisfied === true) return false;
  if (token.productKind === "enterprise") return false;
  return true;
}
