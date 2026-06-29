import { fedrampModeEnabled } from "@/lib/security/fedramp-mode";

const DEFAULT_SESSION_SECONDS = 30 * 24 * 60 * 60;
const FEDRAMP_SESSION_SECONDS = 8 * 60 * 60;

/** JWT session lifetime — shorter in FedRAMP mode (AC-12). */
export function sessionMaxAgeSeconds(): number {
  const raw = process.env.SESSION_MAX_AGE_SECONDS?.trim();
  if (raw) {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return fedrampModeEnabled() ? FEDRAMP_SESSION_SECONDS : DEFAULT_SESSION_SECONDS;
}

export function secureSessionCookiesEnabled(): boolean {
  const url = process.env.NEXTAUTH_URL?.trim() ?? process.env.AUTH_URL?.trim() ?? "";
  return url.startsWith("https://") || process.env.NODE_ENV === "production";
}
