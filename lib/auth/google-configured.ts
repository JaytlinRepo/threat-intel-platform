import { getAuthSecret } from "./auth-secret";

/** Google OAuth / GIS for Lookup sign-in / sign-up (Apple deferred). */
export function googleAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim() &&
      getAuthSecret()
  );
}

/** Public OAuth client id for Google Identity Services (safe in the browser). */
export function googleClientId(): string | null {
  const id = process.env.GOOGLE_CLIENT_ID?.trim();
  return id || null;
}
