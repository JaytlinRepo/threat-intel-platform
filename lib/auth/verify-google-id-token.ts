/**
 * Verifies a Google Identity Services ID token (credential JWT).
 */

import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import { googleAuthConfigured } from "./google-configured";

const GOOGLE_ISSUERS = new Set(["https://accounts.google.com", "accounts.google.com"]);

const googleJwks = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs")
);

export type GoogleIdTokenClaims = {
  email: string;
  emailVerified: boolean;
  name: string;
  sub: string;
};

export async function verifyGoogleIdToken(
  idToken: string
): Promise<GoogleIdTokenClaims | null> {
  if (!googleAuthConfigured()) return null;
  const clientId = process.env.GOOGLE_CLIENT_ID!.trim();
  let payload: JWTPayload;
  try {
    const verified = await jwtVerify(idToken, googleJwks, {
      audience: clientId,
    });
    payload = verified.payload;
  } catch {
    return null;
  }

  const issuer = typeof payload.iss === "string" ? payload.iss : "";
  if (!GOOGLE_ISSUERS.has(issuer)) return null;

  const email = typeof payload.email === "string" ? payload.email.trim() : "";
  if (!email) return null;

  const sub = typeof payload.sub === "string" ? payload.sub.trim() : "";
  if (!sub) return null;

  const name =
    (typeof payload.name === "string" && payload.name.trim()) ||
    email.split("@")[0] ||
    "Analyst";

  return {
    email,
    emailVerified: payload.email_verified === true,
    name,
    sub,
  };
}
