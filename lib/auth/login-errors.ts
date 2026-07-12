import { BRAND_NAME } from "@/lib/brand";

export const LOGIN_ERROR_CODES = [
  "NotProvisioned",
  "DatabaseRequired",
  "Configuration",
  "AccessDenied",
  "OAuthSignin",
  "OAuthCallback",
  "Callback",
  "GoogleEnterpriseDenied",
  "MicrosoftEnterpriseDenied",
  "NeedSignup",
  "Default",
] as const;

export type LoginErrorCode = (typeof LOGIN_ERROR_CODES)[number];

export function loginErrorMessage(code: string | null | undefined): string | null {
  if (!code) return null;
  switch (code) {
    case "NotProvisioned":
      return `Your Microsoft account signed in successfully, but no matching user exists in ${BRAND_NAME} yet. Ask your admin to provision your work email via SCIM or enrollment.`;
    case "DatabaseRequired":
      return "Social sign-in requires database access so we can match your email to a tenant user. Contact your administrator.";
    case "Configuration":
      return "Sign-in isn't configured correctly on this deployment. Contact your administrator.";
    case "AccessDenied":
      return "The identity provider denied access. You may need admin consent for this application.";
    case "GoogleEnterpriseDenied":
      return `This Google account is linked to an enterprise ${BRAND_NAME} tenant. Use Microsoft Entra or your work email and password instead.`;
    case "MicrosoftEnterpriseDenied":
      return `This Microsoft account is linked to an enterprise ${BRAND_NAME} tenant. Use your organization's Entra sign-in or work email and password instead.`;
    case "NeedSignup":
      return "No Lookup account exists for that email yet. Choose a plan and sign up first.";
    case "OAuthSignin":
    case "OAuthCallback":
    case "Callback":
      return "Social sign-in failed during the sign-in flow. Try again, or use email and password.";
    default:
      return "Sign-in failed. Try again or contact your administrator.";
  }
}
