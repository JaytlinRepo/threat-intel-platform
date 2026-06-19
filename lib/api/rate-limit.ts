/** Sliding-window rate limit per API key (in-process; edge-safe for demo). */

interface Bucket {
  count: number;
  windowStartMs: number;
}

const buckets = new Map<string, Bucket>();

function limitPerMinute(): number {
  const raw = process.env.API_RATE_LIMIT_PER_MINUTE;
  const parsed = raw ? Number(raw) : 120;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 120;
}

export function checkApiRateLimit(keyId: string): boolean {
  const limit = limitPerMinute();
  const windowMs = 60_000;
  const now = Date.now();
  const bucket = buckets.get(keyId);

  if (!bucket || now - bucket.windowStartMs >= windowMs) {
    buckets.set(keyId, { count: 1, windowStartMs: now });
    return true;
  }

  if (bucket.count >= limit) {
    return false;
  }

  bucket.count += 1;
  return true;
}

export function resetApiRateLimitsForTests(): void {
  buckets.clear();
}
