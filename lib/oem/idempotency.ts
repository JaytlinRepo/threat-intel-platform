/**
 * Idempotency-Key store for OEM write endpoints (in-process; swap for Redis/Postgres later).
 */

export interface IdempotencyRecord {
  status: number;
  body: unknown;
  createdAt: number;
}

const TTL_MS = 24 * 60 * 60 * 1000;
const store = new Map<string, IdempotencyRecord>();

export function resetOemIdempotencyForTests(): void {
  store.clear();
}

function key(tenantId: string, idempotencyKey: string): string {
  return `${tenantId}|${idempotencyKey}`;
}

export function getIdempotentResponse(
  tenantId: string,
  idempotencyKey: string
): IdempotencyRecord | null {
  const record = store.get(key(tenantId, idempotencyKey));
  if (!record) return null;
  if (Date.now() - record.createdAt > TTL_MS) {
    store.delete(key(tenantId, idempotencyKey));
    return null;
  }
  return record;
}

export function putIdempotentResponse(
  tenantId: string,
  idempotencyKey: string,
  status: number,
  body: unknown
): void {
  store.set(key(tenantId, idempotencyKey), {
    status,
    body,
    createdAt: Date.now(),
  });
}
