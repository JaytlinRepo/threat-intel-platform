/** Sliding-window rate limit per tenant (in-process; edge-safe for demo / single Worker). */

interface Bucket {
  count: number;
  windowStartMs: number;
}

const buckets = new Map<string, Bucket>();

function limitPerMinute(): number {
  const raw = process.env.TENANT_RATE_LIMIT_PER_MINUTE;
  const parsed = raw ? Number(raw) : 300;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 300;
}

function bucketKey(tenantId: string, kind: "read" | "write"): string {
  return `${tenantId}:${kind}`;
}

export function checkTenantRateLimit(
  tenantId: string,
  kind: "read" | "write" = "write"
): boolean {
  const limit = limitPerMinute();
  const windowMs = 60_000;
  const now = Date.now();
  const key = bucketKey(tenantId, kind);
  const bucket = buckets.get(key);

  if (!bucket || now - bucket.windowStartMs >= windowMs) {
    buckets.set(key, { count: 1, windowStartMs: now });
    return true;
  }

  if (bucket.count >= limit) {
    return false;
  }

  bucket.count += 1;
  return true;
}

export function resetTenantRateLimitsForTests(): void {
  buckets.clear();
}
