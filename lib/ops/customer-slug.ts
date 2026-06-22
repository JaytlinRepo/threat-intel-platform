/** Slug + tenant id helpers for customer enrollment. */

export function slugifyCustomerName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 32);
}

export function tenantIdFromSlug(slug: string): string {
  const safe = slugifyCustomerName(slug) || "customer";
  return `tenant_${safe}_prod`;
}

export function adminUserIdFromSlug(slug: string): string {
  const safe = slugifyCustomerName(slug) || "admin";
  return `u_${safe}_admin`;
}

export function isValidCustomerSlug(slug: string): boolean {
  const normalized = slugifyCustomerName(slug);
  return normalized.length >= 2 && normalized === slug;
}
