// Platform operator UI — enrichment health, vendor keys, shared library ops.
// Customer tenant admins never see these surfaces unless their email is on the
// operator allowlist (PLATFORM_OPERATOR_EMAILS or ADMIN_EMAILS).

function parseOperatorEmails(): string[] {
  const raw =
    process.env.PLATFORM_OPERATOR_EMAILS ?? process.env.ADMIN_EMAILS ?? "";
  return raw
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

/** True when this signed-in user may access /ops and operator server actions. */
export function isPlatformOperatorEmail(email: string | undefined | null): boolean {
  if (!email?.trim()) return false;
  const allowlist = parseOperatorEmails();
  if (allowlist.length === 0) return false;
  return allowlist.includes(email.trim().toLowerCase());
}
