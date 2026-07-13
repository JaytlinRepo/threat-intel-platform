/**
 * Lookup signup email policy.
 *
 * Email/password: reputable consumer mail providers only.
 * Google / Microsoft SSO: reputable providers or a custom work domain
 * (not a known disposable / throwaway host).
 */

import { isDisposableEmail } from "@/lib/ide/disposable-domains";

/** Well-known lasting personal / consumer mailbox providers. */
export const REPUTABLE_MAIL_DOMAINS = new Set([
  // Google
  "gmail.com",
  "googlemail.com",
  // Microsoft
  "outlook.com",
  "hotmail.com",
  "live.com",
  "msn.com",
  // Apple
  "icloud.com",
  "me.com",
  "mac.com",
  // Yahoo
  "yahoo.com",
  "ymail.com",
  "yahoo.co.uk",
  // Proton
  "proton.me",
  "protonmail.com",
  "pm.me",
  // Other lasting consumer
  "aol.com",
  "gmx.com",
  "gmx.net",
  "mail.com",
  "hey.com",
  "fastmail.com",
  "fastmail.fm",
  "zoho.com",
]);

export type SignupEmailChannel = "password" | "sso";

export function emailDomain(email: string): string | null {
  const domain = email.split("@")[1]?.toLowerCase().trim();
  if (!domain || !domain.includes(".")) return null;
  return domain;
}

export function isReputableMailDomain(domainOrEmail: string): boolean {
  const domain = domainOrEmail.includes("@")
    ? emailDomain(domainOrEmail)
    : domainOrEmail.toLowerCase().trim();
  if (!domain) return false;
  return REPUTABLE_MAIL_DOMAINS.has(domain);
}

/**
 * Custom org domain — not a free consumer mailbox and not a known disposable.
 * Intended for Google Workspace / Microsoft 365 work SSO accounts.
 */
export function isWorkSignupDomain(domainOrEmail: string): boolean {
  const domain = domainOrEmail.includes("@")
    ? emailDomain(domainOrEmail)
    : domainOrEmail.toLowerCase().trim();
  if (!domain) return false;
  if (isReputableMailDomain(domain)) return false;
  if (isDisposableEmail(`user@${domain}`)) return false;
  // Reject dotted free-mail lookalikes and single-label hosts.
  if (domain.split(".").length < 2) return false;
  return true;
}

export function signupEmailPolicyError(
  email: string,
  channel: SignupEmailChannel
): string | null {
  const normalized = email.trim().toLowerCase();
  const domain = emailDomain(normalized);
  if (!domain) return "Enter a valid email address.";

  if (isDisposableEmail(normalized)) {
    return channel === "password"
      ? "Use a reputable email (Gmail, Outlook, iCloud, …) or sign up with your work Google or Microsoft account."
      : "Disposable email addresses are not allowed. Use a work Google or Microsoft account.";
  }

  if (channel === "password") {
    if (!isReputableMailDomain(domain)) {
      return "Email/password signup requires a reputable provider (Gmail, Outlook, iCloud, Yahoo, Proton, …). For a company email, continue with Google or Microsoft.";
    }
    return null;
  }

  // SSO: reputable consumer OR custom work domain.
  if (isReputableMailDomain(domain) || isWorkSignupDomain(domain)) {
    return null;
  }

  return "Sign in with a reputable personal email or your work Google / Microsoft account.";
}

export function assertSignupEmailAllowed(
  email: string,
  channel: SignupEmailChannel
): void {
  const error = signupEmailPolicyError(email, channel);
  if (error) throw new Error(error);
}

export function isSignupEmailAllowed(
  email: string,
  channel: SignupEmailChannel
): boolean {
  return signupEmailPolicyError(email, channel) === null;
}
