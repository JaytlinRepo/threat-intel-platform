/** Sliding-window rate limits for password / signup-login attempts. */

interface Bucket {
  count: number;
  windowStartMs: number;
}

const buckets = new Map<string, Bucket>();

const WINDOW_MS = 15 * 60 * 1000;
const MAX_PER_EMAIL = 10;
const MAX_PER_IP = 40;

function allow(key: string, limit: number): boolean {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || now - bucket.windowStartMs >= WINDOW_MS) {
    buckets.set(key, { count: 1, windowStartMs: now });
    return true;
  }
  if (bucket.count >= limit) return false;
  bucket.count += 1;
  return true;
}

/** Returns false when this identity should be blocked. */
export function checkLoginRateLimit(input: {
  email?: string | null;
  ip?: string | null;
}): boolean {
  const email = input.email?.trim().toLowerCase();
  if (email && !allow(`email:${email}`, MAX_PER_EMAIL)) return false;
  const ip = input.ip?.trim();
  if (ip && !allow(`ip:${ip}`, MAX_PER_IP)) return false;
  return true;
}

export function clearLoginRateLimit(email: string): void {
  buckets.delete(`email:${email.trim().toLowerCase()}`);
}

export function resetLoginRateLimitsForTests(): void {
  buckets.clear();
}
