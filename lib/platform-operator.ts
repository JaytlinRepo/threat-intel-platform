// Intellescope platform admin — application owner only (enrichment health, customer enrollment).
// Customer users with tenant admin role inside their org are NOT platform administrators.
// Allowlist: PLATFORM_OPERATOR_EMAILS or ADMIN_EMAILS.

function parseOperatorEmails(): string[] {
  const raw =
    process.env.PLATFORM_OPERATOR_EMAILS ?? process.env.ADMIN_EMAILS ?? "";
  return raw
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

/** True when this signed-in user is an Intellescope platform admin (application owner). */
export function isPlatformOperatorEmail(email: string | undefined | null): boolean {
  if (!email?.trim()) return false;
  const allowlist = parseOperatorEmails();
  if (allowlist.length === 0) return false;
  return allowlist.includes(email.trim().toLowerCase());
}
