/**
 * Addresses that must never hit a real ESP (Resend).
 * Covers RFC 2606 reserved TLDs, fixture domains, and Entra guest UPNs
 * (`user_domain.com#EXT#@tenant.onmicrosoft.com`) which are not SMTP mailboxes.
 */

const NON_DELIVERABLE_TLDS = new Set(["test", "example", "invalid", "localhost"]);

const NON_DELIVERABLE_DOMAINS = new Set([
  "example.com",
  "example.net",
  "example.org",
  "example.edu",
]);

/** Azure AD B2B guest UPN — not a deliverable mailbox for Resend. */
export function isEntraGuestUpn(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  return normalized.includes("#ext#");
}

export function isNonDeliverableEmailAddress(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  if (isEntraGuestUpn(normalized)) return true;
  const at = normalized.lastIndexOf("@");
  if (at <= 0 || at === normalized.length - 1) return true;
  const domain = normalized.slice(at + 1);
  if (!domain.includes(".")) return true;
  if (NON_DELIVERABLE_DOMAINS.has(domain)) return true;
  const tld = domain.slice(domain.lastIndexOf(".") + 1);
  return NON_DELIVERABLE_TLDS.has(tld);
}
