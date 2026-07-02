import { BRAND_NAME } from "@/lib/brand";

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
      return `Your Microsoft account signed in successfully, but no matching user exists in ${BRAND_NAME} yet. Ask your admin to provision your work email via SCIM or enrollment.`;
    case "DatabaseRequired":
      return "Microsoft sign-in requires database access so we can match your email to a tenant user. Contact your administrator.";
    case "Configuration":
      return "Sign-in isn't configured correctly on this deployment. Contact your administrator.";
    case "AccessDenied":
      return "Microsoft denied access. You may need admin consent for this application.";
    case "OAuthSignin":
    case "OAuthCallback":
    case "Callback":
      return "Microsoft sign-in failed during the sign-in flow. Ask your administrator to verify the app registration.";
    default:
      return "Sign-in failed. Try again or contact your administrator.";
  }
}
