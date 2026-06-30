/** Cloudflare Worker — persistence goes through PERSISTENCE_API_URL, not local Postgres. */

export async function withTenantContext<T>(_tenantId: string, fn: () => Promise<T>): Promise<T> {
  return fn();
}

export async function withAuthLookupContext<T>(_userId: string, fn: () => Promise<T>): Promise<T> {
  return fn();
}

export async function withAuthEmailContext<T>(_email: string, fn: () => Promise<T>): Promise<T> {
  return fn();
}

export async function withPlatformOperatorContext<T>(fn: () => Promise<T>): Promise<T> {
  return fn();
}
