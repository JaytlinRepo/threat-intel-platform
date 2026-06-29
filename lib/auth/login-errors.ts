export const LOGIN_ERROR_CODES = [
  "NotProvisioned",
  "DatabaseRequired",
  "Configuration",
  "AccessDenied",
  "OAuthSignin",
  "OAuthCallback",
  "Callback",
  "Default",
] as const;

export type LoginErrorCode = (typeof LOGIN_ERROR_CODES)[number];

export function loginErrorMessage(code: string | null | undefined): string | null {
  if (!code) return null;
  switch (code) {
    case "NotProvisioned":
      return "Your Microsoft account signed in successfully, but no matching user exists in ThreatGrid yet. Ask your admin to provision your work email via SCIM or enrollment.";
    case "DatabaseRequired":
      return "Microsoft sign-in requires a configured database (DATABASE_URL) so we can match your email to a tenant user.";
    case "Configuration":
      return "Sign-in is misconfigured on this deployment. Check ENTRA_CLIENT_ID, ENTRA_CLIENT_SECRET, ENTRA_TENANT_ID, and AUTH_SECRET.";
    case "AccessDenied":
      return "Microsoft denied access. You may need admin consent for this application.";
    case "OAuthSignin":
    case "OAuthCallback":
    case "Callback":
      return "Microsoft sign-in failed during the OAuth callback. Confirm the redirect URI matches your Entra app registration.";
    default:
      return "Sign-in failed. Try again or contact your administrator.";
  }
}
