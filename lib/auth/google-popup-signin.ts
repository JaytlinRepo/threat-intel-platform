/**
 * Lookup social OAuth — same-tab redirect (Google / Microsoft).
 */

import { getCsrfToken } from "next-auth/react";

export type OAuthRedirectResult = "redirect" | "error";

export type LookupOAuthProvider = "google" | "microsoft";

async function fetchOAuthAuthorizeUrl(
  provider: LookupOAuthProvider,
  callbackUrl: string
): Promise<string | null> {
  const csrfToken = await getCsrfToken();
  if (!csrfToken) return null;

  const res = await fetch(`/api/auth/signin/${provider}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      csrfToken,
      callbackUrl,
      json: "true",
    }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { url?: string };
  return data.url?.trim() || null;
}

export async function signInWithOAuthRedirect(
  provider: LookupOAuthProvider,
  callbackUrl: string,
  options?: {
    beforeNavigate?: () => Promise<boolean>;
  }
): Promise<OAuthRedirectResult> {
  if (options?.beforeNavigate) {
    const allowed = await options.beforeNavigate();
    if (!allowed) return "error";
  }

  const authorizeUrl = await fetchOAuthAuthorizeUrl(provider, callbackUrl);
  if (!authorizeUrl) return "error";

  window.location.assign(authorizeUrl);
  return "redirect";
}

/** @deprecated Prefer signInWithOAuthRedirect("google", …) */
export async function signInWithGoogleRedirect(
  callbackUrl: string,
  options?: {
    beforeNavigate?: () => Promise<boolean>;
  }
): Promise<OAuthRedirectResult> {
  return signInWithOAuthRedirect("google", callbackUrl, options);
}
