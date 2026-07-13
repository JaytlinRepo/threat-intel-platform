/**
 * Short-lived signed cookie carrying Lookup Google signup choices (plan + terms)
 * across the OAuth round-trip. Never used for enterprise Entra.
 */

import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getAuthSecret } from "@/lib/auth/auth-secret";
import { normalizeIdePlan, type IdePlan } from "@/lib/ide/plans";
import {
  normalizeBillingInterval,
  type BillingInterval,
} from "@/lib/stripe/pricing";

export const LOOKUP_OAUTH_SIGNUP_COOKIE = "lookup_oauth_signup";
export const LOOKUP_OAUTH_CHECKOUT_COOKIE = "lookup_oauth_checkout";

const INTENT_TTL_MS = 15 * 60 * 1000;

export type LookupOauthSignupIntent = {
  plan: IdePlan;
  billingInterval: BillingInterval;
  acceptedTerms: true;
  exp: number;
};

function signPayload(payload: string): string {
  const secret = getAuthSecret();
  if (!secret) throw new Error("AUTH_SECRET is required for Google signup");
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

function encodeIntent(intent: LookupOauthSignupIntent): string {
  const payload = Buffer.from(JSON.stringify(intent), "utf8").toString("base64url");
  return `${payload}.${signPayload(payload)}`;
}

function decodeIntent(raw: string): LookupOauthSignupIntent | null {
  const [payload, signature] = raw.split(".");
  if (!payload || !signature) return null;
  const expected = signPayload(payload);
  try {
    const a = Buffer.from(signature);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      plan?: string;
      billingInterval?: string;
      acceptedTerms?: boolean;
      exp?: number;
    };
    if (!parsed.acceptedTerms || typeof parsed.exp !== "number") return null;
    if (parsed.exp < Date.now()) return null;
    return {
      plan: normalizeIdePlan(parsed.plan),
      billingInterval: normalizeBillingInterval(parsed.billingInterval),
      acceptedTerms: true,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function buildLookupOauthSignupIntent(input: {
  plan: IdePlan;
  billingInterval?: BillingInterval;
}): LookupOauthSignupIntent {
  return {
    plan: normalizeIdePlan(input.plan),
    billingInterval: normalizeBillingInterval(input.billingInterval),
    acceptedTerms: true,
    exp: Date.now() + INTENT_TTL_MS,
  };
}

export async function writeLookupOauthSignupIntent(
  intent: LookupOauthSignupIntent
): Promise<void> {
  cookies().set(LOOKUP_OAUTH_SIGNUP_COOKIE, encodeIntent(intent), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: Math.floor(INTENT_TTL_MS / 1000),
  });
}

export async function peekLookupOauthSignupIntent(): Promise<LookupOauthSignupIntent | null> {
  const raw = cookies().get(LOOKUP_OAUTH_SIGNUP_COOKIE)?.value;
  if (!raw) return null;
  return decodeIntent(raw);
}

export async function consumeLookupOauthSignupIntent(): Promise<LookupOauthSignupIntent | null> {
  const intent = await peekLookupOauthSignupIntent();
  cookies().delete(LOOKUP_OAUTH_SIGNUP_COOKIE);
  return intent;
}

export async function writeLookupOauthCheckoutPath(path: string): Promise<void> {
  cookies().set(LOOKUP_OAUTH_CHECKOUT_COOKIE, path, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60,
  });
}

export async function peekLookupOauthCheckoutPath(): Promise<string | null> {
  const path = cookies().get(LOOKUP_OAUTH_CHECKOUT_COOKIE)?.value?.trim() || null;
  if (!path || !path.startsWith("/lookup/")) return null;
  return path;
}

export async function consumeLookupOauthCheckoutPath(): Promise<string | null> {
  const path = await peekLookupOauthCheckoutPath();
  cookies().delete(LOOKUP_OAUTH_CHECKOUT_COOKIE);
  return path;
}
